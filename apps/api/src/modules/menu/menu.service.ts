// Casos de uso do admin do cardápio unificado: grades, tamanhos, faixas, categorias e ingredientes
// (spec 013, seção 7). Nada de HTTP neste arquivo.
import type {
  CreateCategoryInput,
  CreateGridInput,
  CreateIngredientInput,
  CreateMenuProductInput,
  CreateMenuVariantInput,
  CreateSizeInput,
  CreateTierInput,
  MenuCategory,
  MenuGrid,
  MenuIngredient,
  MenuProduct,
  MenuSize,
  MenuTier,
  MenuVariant,
  StaffMenu,
  UpdateCategoryInput,
  UpdateGridInput,
  UpdateIngredientInput,
  UpdateMenuProductInput,
  UpdateMenuVariantInput,
  UpdateSizeInput,
  UpdateTierInput,
} from '@foodflow/contracts';
import { withTenant, type TenantTx } from '../../platform/db/with-tenant.js';
import { AppError } from '../../platform/http/errors.js';
import type { ServiceContext } from '../../platform/http/service-context.js';
import { newId } from '../../platform/ids.js';
import {
  appendImageDiscarded,
  confirmUpload,
  type ImageStorage,
} from '../../platform/images/index.js';
import { lockMenu } from './menu.lock.js';
import { assertLinkAllowed } from './menu.links.js';
import {
  linkedGroupIds,
  toMenuCategory,
  toMenuGrid,
  toMenuIngredient,
  toMenuProduct,
  toMenuSize,
  toMenuTier,
  toMenuVariant,
  toStaffMenu,
} from './menu.mapper.js';
import { assertCoversActiveSizes, missingPricesForSize } from './menu.prices.js';
import * as repo from './menu.repository.js';

export function getStaffMenu(ctx: ServiceContext): Promise<StaffMenu> {
  return withTenant(ctx, async (tx) => toStaffMenu(await repo.loadStaffMenu(tx)));
}

/** Nenhuma linha mudou: ou a versão é antiga, ou o registro não existe neste tenant. */
export const staleOrMissing = (exists: unknown) =>
  new AppError(exists ? 'version_conflict' : 'not_found');

/** O conjunto enviado tem de ser exatamente o gravado: falta, sobra ou id de outro tenant. */
export function assertSameIds(sent: string[], stored: string[]): void {
  const known = new Set(stored);
  if (sent.length !== stored.length || !sent.every((id) => known.has(id))) {
    throw new AppError('order_mismatch');
  }
}

/** A grade vem no body: se não é do tenant, é 422, e não 404 (decisão 59). */
export async function assertGridExists(tx: TenantTx, gridId: string): Promise<void> {
  if (!(await repo.findGrid(tx, gridId))) {
    throw new AppError('grid_not_found', [{ path: 'gridId', issue: gridId }]);
  }
}

// ── Grades ─────────────────────────────────────────────────────────

async function gridOf(tx: TenantTx, id: string): Promise<MenuGrid> {
  const grid = await repo.findGrid(tx, id);
  if (!grid) throw new AppError('not_found');
  return toMenuGrid(grid, await repo.listSizes(tx, id));
}

export function createGrid(ctx: ServiceContext, input: CreateGridInput): Promise<MenuGrid> {
  return withTenant(ctx, async (tx) => {
    const sort = await repo.nextGridSort(tx);
    const row = await repo.insertGrid(tx, { id: newId(), ...input, sort });
    return toMenuGrid(row, []);
  });
}

export function updateGrid(
  ctx: ServiceContext,
  gridId: string,
  { version, ...changes }: UpdateGridInput,
): Promise<MenuGrid> {
  return withTenant(ctx, async (tx) => {
    const updated = await repo.updateGrid(tx, gridId, version, changes);
    if (!updated) throw staleOrMissing(await repo.findGrid(tx, gridId));
    return gridOf(tx, gridId);
  });
}

export function reorderGrids(ctx: ServiceContext, ids: string[]): Promise<MenuGrid[]> {
  return withTenant(ctx, async (tx) => {
    assertSameIds(ids, await repo.listGridIds(tx));
    await repo.writeOrder(tx, 'menuSizeGrids', ids);
    const sizes = await repo.listSizes(tx);
    return (await repo.listGrids(tx)).map((grid) =>
      toMenuGrid(
        grid,
        sizes.filter((size) => size.gridId === grid.id),
      ),
    );
  });
}

// ── Tamanhos ───────────────────────────────────────────────────────

export function createSize(ctx: ServiceContext, input: CreateSizeInput): Promise<MenuSize> {
  return withTenant(ctx, async (tx) => {
    await lockMenu(tx);
    await assertGridExists(tx, input.gridId);
    const sort = await repo.nextSizeSort(tx, input.gridId);
    // Nasce inativo: não precisa de preço.
    const row = await repo.insertSize(tx, { id: newId(), ...input, sort, active: false });
    return toMenuSize(row);
  });
}

export function updateSize(
  ctx: ServiceContext,
  sizeId: string,
  { version, ...changes }: UpdateSizeInput,
): Promise<MenuSize> {
  return withTenant(ctx, async (tx) => {
    if (changes.active !== undefined || changes.maxParts !== undefined) await lockMenu(tx);
    if (changes.active === true) {
      const current = await repo.findSize(tx, sizeId);
      if (current?.version !== version) throw staleOrMissing(current);
      // Só quem está sendo ativado precisa ter todos os preços.
      if (!current.active) {
        const missing = await missingPricesForSize(tx, current.gridId, sizeId);
        if (missing.length > 0) throw new AppError('prices_incomplete', missing);
      }
    }
    const updated = await repo.updateSize(tx, sizeId, version, changes);
    if (!updated) throw staleOrMissing(await repo.findSize(tx, sizeId));
    return toMenuSize(updated);
  });
}

export function reorderSizes(
  ctx: ServiceContext,
  gridId: string,
  ids: string[],
): Promise<MenuSize[]> {
  return withTenant(ctx, async (tx) => {
    if (!(await repo.findGrid(tx, gridId))) throw new AppError('not_found');
    assertSameIds(
      ids,
      (await repo.listSizes(tx, gridId)).map((size) => size.id),
    );
    await repo.writeOrder(tx, 'menuSizes', ids);
    return (await repo.listSizes(tx, gridId)).map(toMenuSize);
  });
}

// ── Faixas ─────────────────────────────────────────────────────────

/** Relê a faixa para os preços saírem na ordem dos tamanhos. */
async function tierOf(tx: TenantTx, tierId: string): Promise<MenuTier> {
  const tier = await repo.findTier(tx, tierId);
  if (!tier) throw new AppError('not_found');
  return toMenuTier(
    tier,
    await repo.listSizes(tx, tier.gridId),
    await repo.listTierPrices(tx, tierId),
  );
}

export function createTier(
  ctx: ServiceContext,
  { prices, ...input }: CreateTierInput,
): Promise<MenuTier> {
  return withTenant(ctx, async (tx) => {
    await lockMenu(tx);
    await assertGridExists(tx, input.gridId);
    await assertCoversActiveSizes(tx, input.gridId, prices);
    const sort = await repo.nextTierSort(tx, input.gridId);
    const tier = await repo.insertTier(tx, { id: newId(), ...input, sort });
    await repo.replaceTierPrices(tx, tier, prices);
    return tierOf(tx, tier.id);
  });
}

export function updateTier(
  ctx: ServiceContext,
  tierId: string,
  { version, prices, ...changes }: UpdateTierInput,
): Promise<MenuTier> {
  return withTenant(ctx, async (tx) => {
    await lockMenu(tx);
    // O update vem antes: um erro nos preços desfaz a transação inteira.
    const updated = await repo.updateTier(tx, tierId, version, changes);
    if (!updated) throw staleOrMissing(await repo.findTier(tx, tierId));
    if (prices) {
      await assertCoversActiveSizes(tx, updated.gridId, prices);
      await repo.replaceTierPrices(tx, updated, prices);
    }
    return tierOf(tx, tierId);
  });
}

export function reorderTiers(
  ctx: ServiceContext,
  gridId: string,
  ids: string[],
): Promise<MenuTier[]> {
  return withTenant(ctx, async (tx) => {
    if (!(await repo.findGrid(tx, gridId))) throw new AppError('not_found');
    assertSameIds(
      ids,
      (await repo.listTiers(tx, gridId)).map((tier) => tier.id),
    );
    await repo.writeOrder(tx, 'menuTiers', ids);
    const [tiers, sizes, prices] = [
      await repo.listTiers(tx, gridId),
      await repo.listSizes(tx, gridId),
      await repo.listTierPrices(tx),
    ];
    return tiers.map((tier) => toMenuTier(tier, sizes, prices));
  });
}

// ── Categorias ─────────────────────────────────────────────────────

export function createCategory(
  ctx: ServiceContext,
  input: CreateCategoryInput,
): Promise<MenuCategory> {
  return withTenant(ctx, async (tx) => {
    if (input.gridId) await assertGridExists(tx, input.gridId);
    const sort = await repo.nextCategorySort(tx);
    const row = await repo.insertCategory(tx, {
      id: newId(),
      name: input.name,
      gridId: input.gridId ?? null,
      sort,
    });
    return toMenuCategory(row, []);
  });
}

/** A categoria pronta para a resposta, com os grupos ligados. */
export async function categoryOf(tx: TenantTx, row: repo.CategoryRow): Promise<MenuCategory> {
  const links = await repo.listOptionLinks(tx, { categoryId: row.id });
  return toMenuCategory(row, linkedGroupIds(links, { categoryId: row.id }));
}

export function updateCategory(
  ctx: ServiceContext,
  categoryId: string,
  { version, ...changes }: UpdateCategoryInput,
): Promise<MenuCategory> {
  return withTenant(ctx, async (tx) => {
    if (changes.gridId !== undefined) {
      await lockMenu(tx);
      const current = await repo.findCategory(tx, categoryId);
      if (current?.version !== version) throw staleOrMissing(current);
      if (changes.gridId !== current.gridId) {
        if (changes.gridId !== null) await assertGridExists(tx, changes.gridId);
        if (await repo.hasProductsInCategory(tx, categoryId)) {
          throw new AppError('category_has_products');
        }
        // Os grupos já ligados precisam servir para a grade nova (4.5).
        const groups = await repo.findOptionGroups(
          tx,
          (await repo.listOptionLinks(tx, { categoryId })).map((link) => link.groupId),
        );
        const withCombo = await repo.groupIdsWithCombo(
          tx,
          groups.map((group) => group.id),
        );
        for (const group of groups) {
          assertLinkAllowed(group, withCombo.has(group.id), changes.gridId);
        }
      }
    }
    const updated = await repo.updateCategory(tx, categoryId, version, changes);
    if (!updated) throw staleOrMissing(await repo.findCategory(tx, categoryId));
    return categoryOf(tx, updated);
  });
}

export function reorderCategories(ctx: ServiceContext, ids: string[]): Promise<MenuCategory[]> {
  return withTenant(ctx, async (tx) => {
    assertSameIds(ids, await repo.listCategoryIds(tx));
    await repo.writeOrder(tx, 'menuCategories', ids);
    const links = await repo.listOptionLinks(tx);
    return (await repo.listCategories(tx)).map((category) =>
      toMenuCategory(category, linkedGroupIds(links, { categoryId: category.id })),
    );
  });
}

// ── Ingredientes ───────────────────────────────────────────────────

/** Sem acento, sem caixa e com os espaços colapsados. */
export const nameKey = (name: string): string =>
  name
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();

async function assertIngredientNameFree(
  tx: TenantTx,
  name: string,
  exceptId?: string,
): Promise<void> {
  const key = nameKey(name);
  const taken = (await repo.listIngredients(tx)).some(
    (row) => row.id !== exceptId && nameKey(row.name) === key,
  );
  if (taken) throw new AppError('ingredient_duplicated');
}

export function createIngredient(
  ctx: ServiceContext,
  input: CreateIngredientInput,
): Promise<MenuIngredient> {
  return withTenant(ctx, async (tx) => {
    await lockMenu(tx);
    await assertIngredientNameFree(tx, input.name);
    return toMenuIngredient(await repo.insertIngredient(tx, { id: newId(), name: input.name }));
  });
}

export function updateIngredient(
  ctx: ServiceContext,
  ingredientId: string,
  { version, name }: UpdateIngredientInput,
): Promise<MenuIngredient> {
  return withTenant(ctx, async (tx) => {
    await lockMenu(tx);
    const current = await repo.findIngredient(tx, ingredientId);
    if (current?.version !== version) throw staleOrMissing(current);
    await assertIngredientNameFree(tx, name, ingredientId);
    const updated = await repo.updateIngredient(tx, ingredientId, version, name);
    if (!updated) throw staleOrMissing(await repo.findIngredient(tx, ingredientId));
    return toMenuIngredient(updated);
  });
}

export function deleteIngredient(ctx: ServiceContext, ingredientId: string): Promise<void> {
  return withTenant(ctx, async (tx) => {
    if (!(await repo.deleteIngredient(tx, ingredientId))) throw new AppError('not_found');
  });
}

// ── Produtos ───────────────────────────────────────────────────────

/** Produtos por tenant, inativos inclusive (o mesmo teto do catálogo antigo). */
const PRODUCT_LIMIT = 200;
/** Variações por produto, inativas inclusive. */
const VARIANT_LIMIT = 10;

/** O produto pronto para a resposta, com preços, variações e ingredientes. */
export async function productOf(tx: TenantTx, id: string): Promise<MenuProduct> {
  const row = await repo.findProduct(tx, id);
  if (!row) throw new AppError('not_found');
  const category = await repo.findCategory(tx, row.categoryId);
  return toMenuProduct(row, {
    prices: await repo.listProductPrices(tx, [id]),
    variants: await repo.listVariants(tx, { productIds: [id] }),
    ingredients: await repo.listProductIngredients(tx, [id]),
    sizes: category?.gridId ? await repo.listSizes(tx, category.gridId) : [],
    optionGroupIds: linkedGroupIds(await repo.listOptionLinks(tx, { productId: id }), {
      productId: id,
    }),
  });
}

async function variantOf(tx: TenantTx, id: string): Promise<MenuVariant> {
  const row = await repo.findVariant(tx, id);
  if (!row) throw new AppError('not_found');
  return toMenuVariant(row);
}

/** A categoria vem no body: se não é do tenant, é 422, e não 404 (decisão 59). */
async function categoryOrThrow(tx: TenantTx, categoryId: string) {
  const category = await repo.findCategory(tx, categoryId);
  if (!category)
    throw new AppError('category_not_found', [{ path: 'categoryId', issue: categoryId }]);
  return category;
}

/** A faixa tem de ser da grade da categoria. */
async function assertTierInGrid(tx: TenantTx, tierId: string, gridId: string): Promise<void> {
  const tier = await repo.findTier(tx, tierId);
  if (tier?.gridId !== gridId) {
    throw new AppError('tier_not_found', [{ path: 'tierId', issue: tierId }]);
  }
}

export const priceModeInvalid = (path: string) =>
  new AppError('price_mode_invalid', [{ path, issue: 'invalid' }]);

/** Todo id precisa existir no tenant. FOR SHARE: apagar o ingrediente espera esta transação. */
async function assertIngredientsExist(tx: TenantTx, ids: string[]): Promise<void> {
  const known = new Set(await repo.findIngredientIds(tx, ids));
  const missing = ids.filter((id) => !known.has(id));
  if (missing.length > 0) {
    throw new AppError(
      'ingredient_not_found',
      missing.map((id) => ({ path: 'ingredientIds', issue: id })),
    );
  }
}

export function createProduct(
  ctx: ServiceContext,
  { tierId, prices, variants, ingredientIds, ...fields }: CreateMenuProductInput,
): Promise<MenuProduct> {
  return withTenant(ctx, async (tx) => {
    await lockMenu(tx);
    if ((await repo.countProducts(tx)) >= PRODUCT_LIMIT)
      throw new AppError('catalog_limit_reached');
    const category = await categoryOrThrow(tx, fields.categoryId);
    if (category.gridId) {
      // Com grade: a faixa ou o preço próprio, uma só das formas, e nada de variação.
      if (variants !== undefined) throw priceModeInvalid('variants');
      if ((tierId === undefined) === (prices === undefined)) throw priceModeInvalid('tierId');
      if (tierId !== undefined) await assertTierInGrid(tx, tierId, category.gridId);
      else await assertCoversActiveSizes(tx, category.gridId, prices ?? []);
    } else if (tierId !== undefined || prices !== undefined || variants === undefined) {
      // Sem grade: só variações.
      throw priceModeInvalid(variants === undefined ? 'variants' : 'tierId');
    }
    await assertIngredientsExist(tx, ingredientIds);

    const id = newId();
    await repo.insertProduct(tx, { id, ...fields, tierId: tierId ?? null });
    if (prices) await repo.replaceProductPrices(tx, id, prices);
    await repo.insertVariants(
      tx,
      (variants ?? []).map((variant, sort) => ({ id: newId(), productId: id, ...variant, sort })),
    );
    await repo.replaceProductIngredients(tx, id, ingredientIds);
    return productOf(tx, id);
  });
}

export function updateProduct(
  ctx: ServiceContext,
  productId: string,
  { version, tierId, prices, categoryId, active, ...plain }: UpdateMenuProductInput,
): Promise<MenuProduct> {
  return withTenant(ctx, async (tx) => {
    const changes: repo.ProductChanges = { ...plain };
    const touchesPrice = tierId !== undefined || prices !== undefined;
    if (!touchesPrice && categoryId === undefined && active === undefined) {
      if (!(await repo.updateProduct(tx, productId, version, changes))) {
        throw staleOrMissing(await repo.findProduct(tx, productId));
      }
      return productOf(tx, productId);
    }

    await lockMenu(tx);
    const current = await repo.findProduct(tx, productId);
    if (current?.version !== version) throw staleOrMissing(current);

    // Trocar de categoria só vale entre a mesma grade (ou entre categorias sem grade).
    const from = await categoryOrThrow(tx, current.categoryId);
    let target = from;
    if (categoryId !== undefined && categoryId !== current.categoryId) {
      target = await categoryOrThrow(tx, categoryId);
      if (target.gridId !== from.gridId) throw new AppError('category_grid_mismatch');
      // Alvo de combo não vira combo ao entrar numa categoria com grupo de combo (decisão 173).
      if (
        (await repo.productHasComboGroup(tx, { id: productId, categoryId })) &&
        (await repo.comboTargetProductIds(tx, [productId])).size > 0
      ) {
        throw new AppError('combo_nesting_not_allowed');
      }
      changes.categoryId = categoryId;
    }
    if (active !== undefined) changes.active = active;

    let newPrices: { sizeId: string; priceCents: number }[] | undefined;
    if (touchesPrice) {
      if (!target.gridId) throw priceModeInvalid('tierId');
      if (typeof tierId === 'string') {
        // Faixa: apaga os preços próprios.
        if (prices !== undefined) throw priceModeInvalid('prices');
        await assertTierInGrid(tx, tierId, target.gridId);
        changes.tierId = tierId;
        newPrices = [];
      } else if (
        prices !== undefined &&
        (tierId === null || (tierId === undefined && current.tierId === null))
      ) {
        // Preço próprio: na troca de faixa, tierId nulo e prices juntos; num produto que já
        // tem preço próprio, só prices.
        await assertCoversActiveSizes(tx, target.gridId, prices);
        changes.tierId = null;
        newPrices = prices;
      } else {
        throw priceModeInvalid(tierId === null ? 'prices' : 'tierId');
      }
    }
    if (active === true && !current.active && !target.gridId) {
      if ((await repo.countActiveVariants(tx, productId)) === 0) {
        throw new AppError('product_without_variant');
      }
    }

    if (!(await repo.updateProduct(tx, productId, version, changes))) {
      throw staleOrMissing(await repo.findProduct(tx, productId));
    }
    if (newPrices) await repo.replaceProductPrices(tx, productId, newPrices);
    return productOf(tx, productId);
  });
}

/** Troca a lista inteira, na ordem enviada. Não sobe o version do produto. */
export function setProductIngredients(
  ctx: ServiceContext,
  productId: string,
  ingredientIds: string[],
): Promise<MenuProduct> {
  return withTenant(ctx, async (tx) => {
    if (!(await repo.findProduct(tx, productId))) throw new AppError('not_found');
    await assertIngredientsExist(tx, ingredientIds);
    await repo.replaceProductIngredients(tx, productId, ingredientIds);
    return productOf(tx, productId);
  });
}

/**
 * Confere o produto antes de tocar no storage; copia fora da transação; depois grava a chave e
 * o image.discarded da antiga. A última vence. Sem a trava do cardápio: a foto não mexe em
 * preço, ativo nem ordem.
 */
export async function putProductPhoto(
  ctx: ServiceContext,
  storage: ImageStorage,
  productId: string,
  key: string,
): Promise<MenuProduct> {
  await withTenant(ctx, async (tx) => {
    if (!(await repo.findProduct(tx, productId))) throw new AppError('not_found');
  });
  const finalKey = await confirmUpload(storage, { tenantId: ctx.tenantId, key, kind: 'photo' });
  return withTenant(ctx, async (tx) => {
    const current = await repo.findProductForUpdate(tx, productId);
    if (!current) throw new AppError('not_found');
    await repo.setProductPhotoKey(tx, productId, finalKey);
    if (current.photoKey !== null) await discardPhoto(tx, ctx, productId, current.photoKey);
    return productOf(tx, productId);
  });
}

/** Idempotente: sem foto, nada muda e não há evento. */
export function removeProductPhoto(ctx: ServiceContext, productId: string): Promise<MenuProduct> {
  return withTenant(ctx, async (tx) => {
    const current = await repo.findProductForUpdate(tx, productId);
    if (!current) throw new AppError('not_found');
    if (current.photoKey !== null) {
      await repo.setProductPhotoKey(tx, productId, null);
      await discardPhoto(tx, ctx, productId, current.photoKey);
    }
    return productOf(tx, productId);
  });
}

const discardPhoto = (tx: TenantTx, ctx: ServiceContext, productId: string, key: string) =>
  appendImageDiscarded(
    tx,
    { aggregateType: 'menu_product', aggregateId: productId, key },
    ctx.clock,
  );

// ── Variações ──────────────────────────────────────────────────────

export function createVariant(
  ctx: ServiceContext,
  productId: string,
  input: CreateMenuVariantInput,
): Promise<MenuVariant> {
  return withTenant(ctx, async (tx) => {
    await lockMenu(tx);
    const product = await repo.findProduct(tx, productId);
    if (!product) throw new AppError('not_found');
    // Produto de grade tem faixa ou preço próprio, nunca variação.
    if ((await categoryOrThrow(tx, product.categoryId)).gridId) throw priceModeInvalid('variants');
    if ((await repo.countVariants(tx, productId)) >= VARIANT_LIMIT) {
      throw new AppError('catalog_limit_reached');
    }
    const id = newId();
    const sort = await repo.nextVariantSort(tx, productId);
    await repo.insertVariants(tx, [{ id, productId, ...input, sort }]);
    return variantOf(tx, id);
  });
}

export function updateVariant(
  ctx: ServiceContext,
  variantId: string,
  { version, ...changes }: UpdateMenuVariantInput,
): Promise<MenuVariant> {
  return withTenant(ctx, async (tx) => {
    await lockMenu(tx);
    const current = await repo.findVariant(tx, variantId);
    if (current?.version !== version) throw staleOrMissing(current);
    // A última variação ativa de um produto ativo não sai.
    if (changes.active === false && current.active) {
      const product = await repo.findProduct(tx, current.productId);
      if (product?.active && (await repo.countActiveVariants(tx, product.id, variantId)) === 0) {
        throw new AppError('product_without_variant');
      }
    }
    if (!(await repo.updateVariant(tx, variantId, version, changes))) {
      throw staleOrMissing(await repo.findVariant(tx, variantId));
    }
    return variantOf(tx, variantId);
  });
}

export function reorderVariants(
  ctx: ServiceContext,
  productId: string,
  ids: string[],
): Promise<MenuVariant[]> {
  return withTenant(ctx, async (tx) => {
    if (!(await repo.findProduct(tx, productId))) throw new AppError('not_found');
    assertSameIds(ids, await repo.listVariantIds(tx, productId));
    await repo.writeOrder(tx, 'menuVariants', ids);
    return (await repo.listVariants(tx, { productIds: [productId] })).map(toMenuVariant);
  });
}
