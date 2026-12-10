// Casos de uso do admin do cardápio unificado: grades, tamanhos, faixas, categorias e ingredientes
// (spec 013, seção 7). Nada de HTTP neste arquivo.
import type {
  CreateCategoryInput,
  CreateGridInput,
  CreateIngredientInput,
  CreateSizeInput,
  CreateTierInput,
  MenuCategory,
  MenuGrid,
  MenuIngredient,
  MenuSize,
  MenuTier,
  StaffMenu,
  UpdateCategoryInput,
  UpdateGridInput,
  UpdateIngredientInput,
  UpdateSizeInput,
  UpdateTierInput,
} from '@foodflow/contracts';
import { withTenant, type TenantTx } from '../../platform/db/with-tenant.js';
import { AppError } from '../../platform/http/errors.js';
import type { ServiceContext } from '../../platform/http/service-context.js';
import { newId } from '../../platform/ids.js';
import { lockMenu } from './menu.lock.js';
import {
  toMenuCategory,
  toMenuGrid,
  toMenuIngredient,
  toMenuSize,
  toMenuTier,
  toStaffMenu,
} from './menu.mapper.js';
import { assertCoversActiveSizes, missingPricesForSize } from './menu.prices.js';
import * as repo from './menu.repository.js';

export function getStaffMenu(ctx: ServiceContext): Promise<StaffMenu> {
  return withTenant(ctx, async (tx) => toStaffMenu(await repo.loadStaffMenu(tx)));
}

/** Nenhuma linha mudou: ou a versão é antiga, ou o registro não existe neste tenant. */
const staleOrMissing = (exists: unknown) => new AppError(exists ? 'version_conflict' : 'not_found');

/** O conjunto enviado tem de ser exatamente o gravado: falta, sobra ou id de outro tenant. */
function assertSameIds(sent: string[], stored: string[]): void {
  const known = new Set(stored);
  if (sent.length !== stored.length || !sent.every((id) => known.has(id))) {
    throw new AppError('order_mismatch');
  }
}

/** A grade vem no body: se não é do tenant, é 422, e não 404 (decisão 59). */
async function assertGridExists(tx: TenantTx, gridId: string): Promise<void> {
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
    return toMenuCategory(row);
  });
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
      }
    }
    const updated = await repo.updateCategory(tx, categoryId, version, changes);
    if (!updated) throw staleOrMissing(await repo.findCategory(tx, categoryId));
    return toMenuCategory(updated);
  });
}

export function reorderCategories(ctx: ServiceContext, ids: string[]): Promise<MenuCategory[]> {
  return withTenant(ctx, async (tx) => {
    assertSameIds(ids, await repo.listCategoryIds(tx));
    await repo.writeOrder(tx, 'menuCategories', ids);
    return (await repo.listCategories(tx)).map(toMenuCategory);
  });
}

// ── Ingredientes ───────────────────────────────────────────────────

/** Sem acento, sem caixa e com os espaços colapsados. */
const nameKey = (name: string): string =>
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
