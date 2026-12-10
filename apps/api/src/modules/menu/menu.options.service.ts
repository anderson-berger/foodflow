// Casos de uso dos grupos de opções, das opções e das ligações (spec 013, 4.5 e seção 7).
// Nada de HTTP neste arquivo.
import type {
  CreateMenuOptionGroupInput,
  CreateMenuOptionItemInput,
  MenuCategory,
  MenuOptionGroup,
  MenuOptionItem,
  MenuProduct,
  UpdateMenuOptionGroupInput,
  UpdateMenuOptionItemInput,
} from '@foodflow/contracts';
import { withTenant, type TenantTx } from '../../platform/db/with-tenant.js';
import { AppError } from '../../platform/http/errors.js';
import type { ServiceContext } from '../../platform/http/service-context.js';
import { newId } from '../../platform/ids.js';
import { lockMenu } from './menu.lock.js';
import { assertLinkAllowed, assertStaysSatisfiable } from './menu.links.js';
import { toMenuOptionGroup, toMenuOptionItem } from './menu.mapper.js';
import { assertCoversActiveSizes } from './menu.prices.js';
import * as repo from './menu.repository.js';
import {
  assertGridExists,
  assertSameIds,
  categoryOf,
  priceModeInvalid,
  productOf,
  staleOrMissing,
} from './menu.service.js';

/** O grupo pronto para a resposta: opções por (sort, name) e preços na ordem dos tamanhos. */
async function groupOf(tx: TenantTx, row: repo.OptionGroupRow): Promise<MenuOptionGroup> {
  const sizes = row.gridId ? await repo.listSizes(tx, row.gridId) : [];
  const items = await repo.listOptionItems(tx, { groupId: row.id });
  const prices = await repo.listOptionItemPrices(
    tx,
    items.map((item) => item.id),
  );
  return toMenuOptionGroup(
    row,
    items.map((item) => toMenuOptionItem(item, sizes, prices)),
  );
}

async function groupByIdOf(tx: TenantTx, id: string): Promise<MenuOptionGroup> {
  const row = await repo.findOptionGroup(tx, id);
  if (!row) throw new AppError('not_found');
  return groupOf(tx, row);
}

async function itemOf(tx: TenantTx, id: string): Promise<MenuOptionItem> {
  const item = await repo.findOptionItem(tx, id);
  const group = item && (await repo.findOptionGroup(tx, item.groupId));
  if (!item || !group) throw new AppError('not_found');
  const sizes = group.gridId ? await repo.listSizes(tx, group.gridId) : [];
  return toMenuOptionItem(item, sizes, await repo.listOptionItemPrices(tx, [id]));
}

// ── Grupos ─────────────────────────────────────────────────────────

export function createOptionGroup(
  ctx: ServiceContext,
  input: CreateMenuOptionGroupInput,
): Promise<MenuOptionGroup> {
  return withTenant(ctx, async (tx) => {
    await lockMenu(tx);
    if (input.gridId) await assertGridExists(tx, input.gridId);
    if (input.allowPerPart && !input.gridId) throw priceModeInvalid('allowPerPart');
    const sort = await repo.nextOptionGroupSort(tx);
    const row = await repo.insertOptionGroup(tx, {
      id: newId(),
      name: input.name,
      minSelect: input.minSelect,
      maxSelect: input.maxSelect,
      gridId: input.gridId ?? null,
      allowPerPart: input.allowPerPart,
      sort,
      active: true,
    });
    return toMenuOptionGroup(row, []);
  });
}

export function updateOptionGroup(
  ctx: ServiceContext,
  groupId: string,
  { version, ...changes }: UpdateMenuOptionGroupInput,
): Promise<MenuOptionGroup> {
  return withTenant(ctx, async (tx) => {
    await lockMenu(tx);
    const current = await repo.findOptionGroup(tx, groupId);
    if (current?.version !== version) throw staleOrMissing(current);
    if (changes.allowPerPart && !current.gridId) throw priceModeInvalid('allowPerPart');
    // Só o mínimo e o ativo mudam o que a loja consegue atender.
    if (changes.minSelect !== undefined || changes.active !== undefined) {
      const activeItems = await repo.countActiveOptionItems(tx, groupId);
      assertStaysSatisfiable(
        { active: current.active, minSelect: current.minSelect, activeItems },
        {
          active: changes.active ?? current.active,
          minSelect: changes.minSelect ?? current.minSelect,
          activeItems,
        },
      );
    }
    const updated = await repo.updateOptionGroup(tx, groupId, version, changes);
    if (!updated) throw staleOrMissing(await repo.findOptionGroup(tx, groupId));
    return groupOf(tx, updated);
  });
}

export function reorderOptionGroups(
  ctx: ServiceContext,
  ids: string[],
): Promise<MenuOptionGroup[]> {
  return withTenant(ctx, async (tx) => {
    assertSameIds(ids, await repo.listOptionGroupIds(tx));
    await repo.writeOrder(tx, 'menuOptionGroups', ids);
    const groups: MenuOptionGroup[] = [];
    for (const row of await repo.listOptionGroups(tx)) groups.push(await groupOf(tx, row));
    return groups;
  });
}

// ── Opções ─────────────────────────────────────────────────────────

/** Antes de gravar: o grupo continua atendível com `delta` opções ativas a mais? */
async function assertGroupAcceptsItems(
  tx: TenantTx,
  group: repo.OptionGroupRow,
  delta: 1 | -1,
): Promise<void> {
  const activeItems = await repo.countActiveOptionItems(tx, group.id);
  const { active, minSelect } = group;
  assertStaysSatisfiable(
    { active, minSelect, activeItems },
    { active, minSelect, activeItems: activeItems + delta },
  );
}

/** Combo (decisão 173): a variação existe e não há combo dentro de combo, em nenhum dos sentidos. */
async function assertComboAllowed(
  tx: TenantTx,
  group: repo.OptionGroupRow,
  variantId: string,
): Promise<void> {
  const variant = await repo.findVariant(tx, variantId);
  const product = variant && (await repo.findProduct(tx, variant.productId));
  if (!variant || !product) {
    throw new AppError('variant_not_found', [{ path: 'variantId', issue: variantId }]);
  }
  // Um combo fica onde não há grade.
  if (await repo.groupHasGridTarget(tx, group.id)) throw new AppError('option_group_grid_mismatch');
  // O produto da variação já é combo: tem um grupo com opção de combo.
  if (await repo.productHasComboGroup(tx, product)) throw new AppError('combo_nesting_not_allowed');
  // O grupo já chega a um produto que é alvo de combo, ou ao próprio alvo desta opção.
  const reached = await repo.productIdsReachedByGroup(tx, group.id);
  if (reached.includes(product.id)) throw new AppError('combo_nesting_not_allowed');
  if ((await repo.comboTargetProductIds(tx, reached)).size > 0) {
    throw new AppError('combo_nesting_not_allowed');
  }
}

export function createOptionItem(
  ctx: ServiceContext,
  groupId: string,
  input: CreateMenuOptionItemInput,
): Promise<MenuOptionItem> {
  return withTenant(ctx, async (tx) => {
    await lockMenu(tx);
    const group = await repo.findOptionGroup(tx, groupId);
    if (!group) throw new AppError('not_found');
    const id = newId();
    const base = { id, groupId, sort: await repo.nextOptionItemSort(tx, groupId), active: true };

    if ('prices' in input) {
      // Grupo de grade: nome e um preço por tamanho ativo.
      if (!group.gridId) throw priceModeInvalid('prices');
      await assertCoversActiveSizes(tx, group.gridId, input.prices);
      await assertGroupAcceptsItems(tx, group, 1);
      await repo.insertOptionItem(tx, { ...base, name: input.name });
      await repo.replaceOptionItemPrices(tx, id, input.prices);
    } else if ('variantId' in input) {
      // Combo: só em grupo sem grade.
      if (group.gridId) throw priceModeInvalid('variantId');
      await assertComboAllowed(tx, group, input.variantId);
      await assertGroupAcceptsItems(tx, group, 1);
      await repo.insertOptionItem(tx, {
        ...base,
        variantId: input.variantId,
        priceCents: input.priceCents,
      });
    } else {
      if (group.gridId) throw priceModeInvalid('priceCents');
      await assertGroupAcceptsItems(tx, group, 1);
      await repo.insertOptionItem(tx, { ...base, name: input.name, priceCents: input.priceCents });
    }
    return itemOf(tx, id);
  });
}

export function updateOptionItem(
  ctx: ServiceContext,
  itemId: string,
  { version, prices, ...changes }: UpdateMenuOptionItemInput,
): Promise<MenuOptionItem> {
  return withTenant(ctx, async (tx) => {
    await lockMenu(tx);
    const current = await repo.findOptionItem(tx, itemId);
    if (current?.version !== version) throw staleOrMissing(current);
    const group = await repo.findOptionGroup(tx, current.groupId);
    if (!group) throw new AppError('not_found');

    // Cada forma só muda o que é dela. O combo não tem nome e o variantId não muda.
    if (changes.name !== undefined && current.variantId !== null) throw priceModeInvalid('name');
    if (changes.priceCents !== undefined && group.gridId) throw priceModeInvalid('priceCents');
    if (prices !== undefined) {
      if (!group.gridId) throw priceModeInvalid('prices');
      await assertCoversActiveSizes(tx, group.gridId, prices);
    }
    if (changes.active !== undefined && changes.active !== current.active) {
      await assertGroupAcceptsItems(tx, group, changes.active ? 1 : -1);
    }

    if (!(await repo.updateOptionItem(tx, itemId, version, changes))) {
      throw staleOrMissing(await repo.findOptionItem(tx, itemId));
    }
    if (prices) await repo.replaceOptionItemPrices(tx, itemId, prices);
    return itemOf(tx, itemId);
  });
}

export function reorderOptionItems(
  ctx: ServiceContext,
  groupId: string,
  ids: string[],
): Promise<MenuOptionItem[]> {
  return withTenant(ctx, async (tx) => {
    if (!(await repo.findOptionGroup(tx, groupId))) throw new AppError('not_found');
    assertSameIds(ids, await repo.listOptionItemIds(tx, groupId));
    await repo.writeOrder(tx, 'menuOptionItems', ids);
    return (await groupByIdOf(tx, groupId)).items;
  });
}

// ── Ligações ───────────────────────────────────────────────────────

/**
 * Confere cada grupo contra a grade do destino (C4) e o combo contra o combo (decisão 173).
 * `productIds` são os produtos que passam a receber os grupos.
 */
async function assertGroupsLinkable(
  tx: TenantTx,
  groupIds: string[],
  targetGridId: string | null,
  productIds: string[],
): Promise<void> {
  const groups = await repo.findOptionGroups(tx, groupIds);
  const known = new Set(groups.map((group) => group.id));
  const missing = groupIds.filter((id) => !known.has(id));
  if (missing.length > 0) {
    throw new AppError(
      'option_group_not_found',
      missing.map((id) => ({ path: 'groupIds', issue: id })),
    );
  }
  const withCombo = await repo.groupIdsWithCombo(tx, groupIds);
  for (const group of groups) assertLinkAllowed(group, withCombo.has(group.id), targetGridId);
  // Um produto que é alvo de combo não recebe grupo com combo.
  if (withCombo.size > 0 && (await repo.comboTargetProductIds(tx, productIds)).size > 0) {
    throw new AppError('combo_nesting_not_allowed');
  }
}

/** Troca a lista inteira de grupos da categoria, na ordem enviada. */
export function setCategoryOptionGroups(
  ctx: ServiceContext,
  categoryId: string,
  groupIds: string[],
): Promise<MenuCategory> {
  return withTenant(ctx, async (tx) => {
    await lockMenu(tx);
    const category = await repo.findCategory(tx, categoryId);
    if (!category) throw new AppError('not_found');
    const products = (await repo.listProducts(tx)).filter((p) => p.categoryId === categoryId);
    await assertGroupsLinkable(
      tx,
      groupIds,
      category.gridId,
      products.map((product) => product.id),
    );
    await repo.replaceOptionLinks(tx, { categoryId }, groupIds);
    return categoryOf(tx, category);
  });
}

/** Troca a lista inteira de grupos do produto, na ordem enviada. */
export function setProductOptionGroups(
  ctx: ServiceContext,
  productId: string,
  groupIds: string[],
): Promise<MenuProduct> {
  return withTenant(ctx, async (tx) => {
    await lockMenu(tx);
    const product = await repo.findProduct(tx, productId);
    if (!product) throw new AppError('not_found');
    const category = await repo.findCategory(tx, product.categoryId);
    await assertGroupsLinkable(tx, groupIds, category?.gridId ?? null, [productId]);
    await repo.replaceOptionLinks(tx, { productId }, groupIds);
    return productOf(tx, productId);
  });
}
