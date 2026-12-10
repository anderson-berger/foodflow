// SQL do cardápio unificado. Toda função recebe TenantTx (spec 000, 6.1).
import type { DB } from '@foodflow/db';
import { sql, type Insertable, type Selectable } from 'kysely';
import type { TenantTx } from '../../platform/db/with-tenant.js';

type Row<T extends keyof DB> = Omit<Insertable<DB[T]>, 'tenantId'>;

export type GridRow = Selectable<DB['menuSizeGrids']>;
export type SizeRow = Selectable<DB['menuSizes']>;
export type TierRow = Selectable<DB['menuTiers']>;
export type TierPriceRow = Selectable<DB['menuTierPrices']>;
export type CategoryRow = Selectable<DB['menuCategories']>;
export type IngredientRow = Selectable<DB['menuIngredients']>;
export type ProductPriceRow = Selectable<DB['menuProductPrices']>;
export type ProductIngredientRow = Selectable<DB['menuProductIngredients']>;
/** O esgotado efetivo já vem calculado (soldOutNow). */
export type ProductRow = Selectable<DB['menuProducts']> & { soldOutNow: boolean };
export type VariantRow = Selectable<DB['menuVariants']> & { soldOutNow: boolean };

export interface StaffMenuRows {
  grids: GridRow[];
  sizes: SizeRow[];
  tiers: TierRow[];
  tierPrices: TierPriceRow[];
  categories: CategoryRow[];
  ingredients: IngredientRow[];
  products: ProductRow[];
  productPrices: ProductPriceRow[];
  variants: VariantRow[];
  productIngredients: ProductIngredientRow[];
}

const touch = { updatedAt: sql<Date>`now()` };
/** Esgotado efetivo: até reativar (sem prazo) ou até o prazo passar. Relógio do banco. */
const soldOutNow = (alias: string) =>
  sql<boolean>`${sql.ref(`${alias}.soldOut`)} and (${sql.ref(`${alias}.soldOutUntil`)} is null or ${sql.ref(`${alias}.soldOutUntil`)} > now())`.as(
    'soldOutNow',
  );
const nextOf = (max: number | string | bigint | null): number =>
  max === null ? 0 : Number(max) + 1;

// ── Leitura ────────────────────────────────────────────────────────

export const listGrids = (tx: TenantTx): Promise<GridRow[]> =>
  tx
    .selectFrom('menuSizeGrids')
    .selectAll()
    .where('tenantId', '=', tx.tenantId)
    .orderBy('sort')
    .orderBy('name')
    .orderBy('id')
    .execute();

export const listSizes = (tx: TenantTx, gridId?: string): Promise<SizeRow[]> => {
  let query = tx.selectFrom('menuSizes').selectAll().where('tenantId', '=', tx.tenantId);
  if (gridId) query = query.where('gridId', '=', gridId);
  return query.orderBy('sort').orderBy('name').orderBy('id').execute();
};

export const listTiers = (tx: TenantTx, gridId?: string): Promise<TierRow[]> => {
  let query = tx.selectFrom('menuTiers').selectAll().where('tenantId', '=', tx.tenantId);
  if (gridId) query = query.where('gridId', '=', gridId);
  return query.orderBy('sort').orderBy('name').orderBy('id').execute();
};

export const listTierPrices = (tx: TenantTx, tierId?: string): Promise<TierPriceRow[]> => {
  let query = tx.selectFrom('menuTierPrices').selectAll().where('tenantId', '=', tx.tenantId);
  if (tierId) query = query.where('tierId', '=', tierId);
  return query.execute();
};

export const listCategories = (tx: TenantTx): Promise<CategoryRow[]> =>
  tx
    .selectFrom('menuCategories')
    .selectAll()
    .where('tenantId', '=', tx.tenantId)
    .orderBy('sort')
    .orderBy('name')
    .orderBy('id')
    .execute();

export const listIngredients = (tx: TenantTx): Promise<IngredientRow[]> =>
  tx.selectFrom('menuIngredients').selectAll().where('tenantId', '=', tx.tenantId).execute();

/** Sem ids, todos os produtos do tenant. A ordem final é do mapper (compareProducts). */
export const listProducts = (tx: TenantTx, ids?: string[]): Promise<ProductRow[]> => {
  let query = tx
    .selectFrom('menuProducts as product')
    .selectAll('product')
    .select(soldOutNow('product'))
    .where('product.tenantId', '=', tx.tenantId);
  if (ids) query = query.where('product.id', 'in', ids);
  return query.orderBy('product.name').orderBy('product.id').execute();
};

export const listProductPrices = (tx: TenantTx, productIds?: string[]) => {
  let query = tx.selectFrom('menuProductPrices').selectAll().where('tenantId', '=', tx.tenantId);
  if (productIds) query = query.where('productId', 'in', productIds);
  return query.execute();
};

export const listVariants = (
  tx: TenantTx,
  filter: { productIds?: string[]; ids?: string[] } = {},
): Promise<VariantRow[]> => {
  let query = tx
    .selectFrom('menuVariants as variant')
    .selectAll('variant')
    .select(soldOutNow('variant'))
    .where('variant.tenantId', '=', tx.tenantId);
  if (filter.productIds) query = query.where('variant.productId', 'in', filter.productIds);
  if (filter.ids) query = query.where('variant.id', 'in', filter.ids);
  return query.orderBy('variant.sort').orderBy('variant.name').orderBy('variant.id').execute();
};

export const listProductIngredients = (tx: TenantTx, productIds?: string[]) => {
  let query = tx
    .selectFrom('menuProductIngredients')
    .selectAll()
    .where('tenantId', '=', tx.tenantId);
  if (productIds) query = query.where('productId', 'in', productIds);
  return query.orderBy('sort').orderBy('ingredientId').execute();
};

export async function loadStaffMenu(tx: TenantTx): Promise<StaffMenuRows> {
  return {
    grids: await listGrids(tx),
    sizes: await listSizes(tx),
    tiers: await listTiers(tx),
    tierPrices: await listTierPrices(tx),
    categories: await listCategories(tx),
    ingredients: await listIngredients(tx),
    products: await listProducts(tx),
    productPrices: await listProductPrices(tx),
    variants: await listVariants(tx),
    productIngredients: await listProductIngredients(tx),
  };
}

export const findProduct = (tx: TenantTx, id: string): Promise<ProductRow | undefined> =>
  tx
    .selectFrom('menuProducts as product')
    .selectAll('product')
    .select(soldOutNow('product'))
    .where('product.tenantId', '=', tx.tenantId)
    .where('product.id', '=', id)
    .executeTakeFirst();

/** Trava a linha até o fim da transação: a foto é "a última vence". */
export const findProductForUpdate = (
  tx: TenantTx,
  id: string,
): Promise<Selectable<DB['menuProducts']> | undefined> =>
  tx
    .selectFrom('menuProducts')
    .selectAll()
    .where('tenantId', '=', tx.tenantId)
    .where('id', '=', id)
    .forUpdate()
    .executeTakeFirst();

export const findVariant = (tx: TenantTx, id: string): Promise<VariantRow | undefined> =>
  tx
    .selectFrom('menuVariants as variant')
    .selectAll('variant')
    .select(soldOutNow('variant'))
    .where('variant.tenantId', '=', tx.tenantId)
    .where('variant.id', '=', id)
    .executeTakeFirst();

/** Os ids que existem no tenant. FOR SHARE: apagar o ingrediente espera esta transação. */
export async function findIngredientIds(tx: TenantTx, ids: string[]): Promise<string[]> {
  if (ids.length === 0) return [];
  const rows = await tx
    .selectFrom('menuIngredients')
    .select('id')
    .where('tenantId', '=', tx.tenantId)
    .where('id', 'in', ids)
    .forShare()
    .execute();
  return rows.map((row) => row.id);
}

export async function countProducts(tx: TenantTx): Promise<number> {
  const row = await tx
    .selectFrom('menuProducts')
    .select((eb) => eb.fn.countAll().as('count'))
    .where('tenantId', '=', tx.tenantId)
    .executeTakeFirstOrThrow();
  return Number(row.count);
}

export async function countVariants(tx: TenantTx, productId: string): Promise<number> {
  const row = await tx
    .selectFrom('menuVariants')
    .select((eb) => eb.fn.countAll().as('count'))
    .where('tenantId', '=', tx.tenantId)
    .where('productId', '=', productId)
    .executeTakeFirstOrThrow();
  return Number(row.count);
}

/** As variações ativas do produto, sem contar a de id `except`. */
export async function countActiveVariants(
  tx: TenantTx,
  productId: string,
  except?: string,
): Promise<number> {
  let query = tx
    .selectFrom('menuVariants')
    .select((eb) => eb.fn.countAll().as('count'))
    .where('tenantId', '=', tx.tenantId)
    .where('productId', '=', productId)
    .where('active', '=', true);
  if (except) query = query.where('id', '<>', except);
  return Number((await query.executeTakeFirstOrThrow()).count);
}

export async function listVariantIds(tx: TenantTx, productId: string): Promise<string[]> {
  return (await listVariants(tx, { productIds: [productId] })).map((row) => row.id);
}

export const findGrid = (tx: TenantTx, id: string): Promise<GridRow | undefined> =>
  tx
    .selectFrom('menuSizeGrids')
    .selectAll()
    .where('tenantId', '=', tx.tenantId)
    .where('id', '=', id)
    .executeTakeFirst();

export const findSize = (tx: TenantTx, id: string): Promise<SizeRow | undefined> =>
  tx
    .selectFrom('menuSizes')
    .selectAll()
    .where('tenantId', '=', tx.tenantId)
    .where('id', '=', id)
    .executeTakeFirst();

export const findTier = (tx: TenantTx, id: string): Promise<TierRow | undefined> =>
  tx
    .selectFrom('menuTiers')
    .selectAll()
    .where('tenantId', '=', tx.tenantId)
    .where('id', '=', id)
    .executeTakeFirst();

export const findCategory = (tx: TenantTx, id: string): Promise<CategoryRow | undefined> =>
  tx
    .selectFrom('menuCategories')
    .selectAll()
    .where('tenantId', '=', tx.tenantId)
    .where('id', '=', id)
    .executeTakeFirst();

export const findIngredient = (tx: TenantTx, id: string): Promise<IngredientRow | undefined> =>
  tx
    .selectFrom('menuIngredients')
    .selectAll()
    .where('tenantId', '=', tx.tenantId)
    .where('id', '=', id)
    .executeTakeFirst();

// ── Próxima posição ────────────────────────────────────────────────

export async function nextGridSort(tx: TenantTx): Promise<number> {
  const row = await tx
    .selectFrom('menuSizeGrids')
    .select((eb) => eb.fn.max('sort').as('max'))
    .where('tenantId', '=', tx.tenantId)
    .executeTakeFirstOrThrow();
  return nextOf(row.max);
}

export async function nextSizeSort(tx: TenantTx, gridId: string): Promise<number> {
  const row = await tx
    .selectFrom('menuSizes')
    .select((eb) => eb.fn.max('sort').as('max'))
    .where('tenantId', '=', tx.tenantId)
    .where('gridId', '=', gridId)
    .executeTakeFirstOrThrow();
  return nextOf(row.max);
}

export async function nextTierSort(tx: TenantTx, gridId: string): Promise<number> {
  const row = await tx
    .selectFrom('menuTiers')
    .select((eb) => eb.fn.max('sort').as('max'))
    .where('tenantId', '=', tx.tenantId)
    .where('gridId', '=', gridId)
    .executeTakeFirstOrThrow();
  return nextOf(row.max);
}

export async function nextVariantSort(tx: TenantTx, productId: string): Promise<number> {
  const row = await tx
    .selectFrom('menuVariants')
    .select((eb) => eb.fn.max('sort').as('max'))
    .where('tenantId', '=', tx.tenantId)
    .where('productId', '=', productId)
    .executeTakeFirstOrThrow();
  return nextOf(row.max);
}

export async function nextCategorySort(tx: TenantTx): Promise<number> {
  const row = await tx
    .selectFrom('menuCategories')
    .select((eb) => eb.fn.max('sort').as('max'))
    .where('tenantId', '=', tx.tenantId)
    .executeTakeFirstOrThrow();
  return nextOf(row.max);
}

// ── Gravação ───────────────────────────────────────────────────────

export interface GridChanges {
  name?: string | undefined;
  partLabel?: string | undefined;
  partLabelPlural?: string | undefined;
  pricingRule?: 'highest' | 'average' | undefined;
  fractionOptionPricing?: 'full' | 'proportional' | undefined;
  allowMixedCategories?: boolean | undefined;
}

export interface SizeChanges {
  name?: string | undefined;
  diameterCm?: number | null | undefined;
  slices?: number | null | undefined;
  maxParts?: number | undefined;
  active?: boolean | undefined;
}

export interface TierChanges {
  name?: string | undefined;
}

export interface CategoryChanges {
  name?: string | undefined;
  gridId?: string | null | undefined;
  active?: boolean | undefined;
}

export const insertGrid = (tx: TenantTx, row: Row<'menuSizeGrids'>): Promise<GridRow> =>
  tx
    .insertInto('menuSizeGrids')
    .values({ ...row, tenantId: tx.tenantId })
    .returningAll()
    .executeTakeFirstOrThrow();

export const insertSize = (tx: TenantTx, row: Row<'menuSizes'>): Promise<SizeRow> =>
  tx
    .insertInto('menuSizes')
    .values({ ...row, tenantId: tx.tenantId })
    .returningAll()
    .executeTakeFirstOrThrow();

export const insertTier = (tx: TenantTx, row: Row<'menuTiers'>): Promise<TierRow> =>
  tx
    .insertInto('menuTiers')
    .values({ ...row, tenantId: tx.tenantId })
    .returningAll()
    .executeTakeFirstOrThrow();

export const insertCategory = (tx: TenantTx, row: Row<'menuCategories'>): Promise<CategoryRow> =>
  tx
    .insertInto('menuCategories')
    .values({ ...row, tenantId: tx.tenantId })
    .returningAll()
    .executeTakeFirstOrThrow();

export const insertIngredient = (
  tx: TenantTx,
  row: Row<'menuIngredients'>,
): Promise<IngredientRow> =>
  tx
    .insertInto('menuIngredients')
    .values({ ...row, tenantId: tx.tenantId })
    .returningAll()
    .executeTakeFirstOrThrow();

/** Devolve undefined se nenhuma linha tinha esse id e essa versão. */
export const updateGrid = (
  tx: TenantTx,
  id: string,
  version: number,
  changes: GridChanges,
): Promise<GridRow | undefined> =>
  tx
    .updateTable('menuSizeGrids')
    .set({ ...changes, version: version + 1, ...touch })
    .where('tenantId', '=', tx.tenantId)
    .where('id', '=', id)
    .where('version', '=', version)
    .returningAll()
    .executeTakeFirst();

export const updateSize = (
  tx: TenantTx,
  id: string,
  version: number,
  changes: SizeChanges,
): Promise<SizeRow | undefined> =>
  tx
    .updateTable('menuSizes')
    .set({ ...changes, version: version + 1, ...touch })
    .where('tenantId', '=', tx.tenantId)
    .where('id', '=', id)
    .where('version', '=', version)
    .returningAll()
    .executeTakeFirst();

/** Sem changes, só o version e o updated_at mudam (ex.: troca de preços). */
export const updateTier = (
  tx: TenantTx,
  id: string,
  version: number,
  changes: TierChanges,
): Promise<TierRow | undefined> =>
  tx
    .updateTable('menuTiers')
    .set({ ...changes, version: version + 1, ...touch })
    .where('tenantId', '=', tx.tenantId)
    .where('id', '=', id)
    .where('version', '=', version)
    .returningAll()
    .executeTakeFirst();

export const updateCategory = (
  tx: TenantTx,
  id: string,
  version: number,
  changes: CategoryChanges,
): Promise<CategoryRow | undefined> =>
  tx
    .updateTable('menuCategories')
    .set({ ...changes, version: version + 1, ...touch })
    .where('tenantId', '=', tx.tenantId)
    .where('id', '=', id)
    .where('version', '=', version)
    .returningAll()
    .executeTakeFirst();

export const updateIngredient = (
  tx: TenantTx,
  id: string,
  version: number,
  name: string,
): Promise<IngredientRow | undefined> =>
  tx
    .updateTable('menuIngredients')
    .set({ name, version: version + 1, ...touch })
    .where('tenantId', '=', tx.tenantId)
    .where('id', '=', id)
    .where('version', '=', version)
    .returningAll()
    .executeTakeFirst();

/** O cascade da migration tira o ingrediente dos produtos. */
export async function deleteIngredient(tx: TenantTx, id: string): Promise<boolean> {
  const row = await tx
    .deleteFrom('menuIngredients')
    .where('tenantId', '=', tx.tenantId)
    .where('id', '=', id)
    .returning('id')
    .executeTakeFirst();
  return row !== undefined;
}

/** Troca todos os preços da faixa. O grid_id vai junto: as FKs compostas seguram a grade. */
export async function replaceTierPrices(
  tx: TenantTx,
  tier: { id: string; gridId: string },
  prices: readonly { sizeId: string; priceCents: number }[],
): Promise<void> {
  await tx
    .deleteFrom('menuTierPrices')
    .where('tenantId', '=', tx.tenantId)
    .where('tierId', '=', tier.id)
    .execute();
  if (prices.length === 0) return;
  await tx
    .insertInto('menuTierPrices')
    .values(
      prices.map((price) => ({
        ...price,
        tierId: tier.id,
        gridId: tier.gridId,
        tenantId: tx.tenantId,
      })),
    )
    .execute();
}

export interface ProductChanges {
  categoryId?: string | undefined;
  name?: string | undefined;
  description?: string | undefined;
  color?: string | null | undefined;
  featured?: boolean | undefined;
  active?: boolean | undefined;
  tierId?: string | null | undefined;
}

export interface VariantChanges {
  name?: string | undefined;
  priceCents?: number | undefined;
  active?: boolean | undefined;
}

export const insertProduct = (tx: TenantTx, row: Row<'menuProducts'>): Promise<void> =>
  tx
    .insertInto('menuProducts')
    .values({ ...row, tenantId: tx.tenantId })
    .execute()
    .then(() => undefined);

export async function insertVariants(tx: TenantTx, rows: Row<'menuVariants'>[]): Promise<void> {
  if (rows.length === 0) return;
  await tx
    .insertInto('menuVariants')
    .values(rows.map((row) => ({ ...row, tenantId: tx.tenantId })))
    .execute();
}

/** Devolve se alguma linha mudou: false = versão antiga ou id inexistente. */
export async function updateProduct(
  tx: TenantTx,
  id: string,
  version: number,
  changes: ProductChanges,
): Promise<boolean> {
  const row = await tx
    .updateTable('menuProducts')
    .set({ ...changes, version: version + 1, ...touch })
    .where('tenantId', '=', tx.tenantId)
    .where('id', '=', id)
    .where('version', '=', version)
    .returning('id')
    .executeTakeFirst();
  return row !== undefined;
}

export async function updateVariant(
  tx: TenantTx,
  id: string,
  version: number,
  changes: VariantChanges,
): Promise<boolean> {
  const row = await tx
    .updateTable('menuVariants')
    .set({ ...changes, version: version + 1, ...touch })
    .where('tenantId', '=', tx.tenantId)
    .where('id', '=', id)
    .where('version', '=', version)
    .returning('id')
    .executeTakeFirst();
  return row !== undefined;
}

/** Grava (ou zera) a chave da foto e soma 1 no version. A linha já foi travada. */
export async function setProductPhotoKey(
  tx: TenantTx,
  id: string,
  photoKey: string | null,
): Promise<void> {
  await tx
    .updateTable('menuProducts')
    .set({ photoKey, version: sql<number>`version + 1`, ...touch })
    .where('tenantId', '=', tx.tenantId)
    .where('id', '=', id)
    .execute();
}

/** Troca todos os preços próprios do produto. */
export async function replaceProductPrices(
  tx: TenantTx,
  productId: string,
  prices: readonly { sizeId: string; priceCents: number }[],
): Promise<void> {
  await tx
    .deleteFrom('menuProductPrices')
    .where('tenantId', '=', tx.tenantId)
    .where('productId', '=', productId)
    .execute();
  if (prices.length === 0) return;
  await tx
    .insertInto('menuProductPrices')
    .values(prices.map((price) => ({ ...price, productId, tenantId: tx.tenantId })))
    .execute();
}

/** Troca a lista inteira, com a ordem enviada em sort. */
export async function replaceProductIngredients(
  tx: TenantTx,
  productId: string,
  ingredientIds: readonly string[],
): Promise<void> {
  await tx
    .deleteFrom('menuProductIngredients')
    .where('tenantId', '=', tx.tenantId)
    .where('productId', '=', productId)
    .execute();
  if (ingredientIds.length === 0) return;
  await tx
    .insertInto('menuProductIngredients')
    .values(
      ingredientIds.map((ingredientId, sort) => ({
        productId,
        ingredientId,
        sort,
        tenantId: tx.tenantId,
      })),
    )
    .execute();
}

type OrderedTable = 'menuSizeGrids' | 'menuSizes' | 'menuTiers' | 'menuCategories' | 'menuVariants';

export async function writeOrder(tx: TenantTx, table: OrderedTable, ids: string[]): Promise<void> {
  for (const [position, id] of ids.entries()) {
    await tx
      .updateTable(table)
      .set({ sort: position, ...touch })
      .where('tenantId', '=', tx.tenantId)
      .where('id', '=', id)
      .execute();
  }
}

export async function listGridIds(tx: TenantTx): Promise<string[]> {
  return (await listGrids(tx)).map((row) => row.id);
}

export async function listCategoryIds(tx: TenantTx): Promise<string[]> {
  return (await listCategories(tx)).map((row) => row.id);
}

export async function hasProductsInCategory(tx: TenantTx, categoryId: string): Promise<boolean> {
  const row = await tx
    .selectFrom('menuProducts')
    .select('id')
    .where('tenantId', '=', tx.tenantId)
    .where('categoryId', '=', categoryId)
    .limit(1)
    .executeTakeFirst();
  return row !== undefined;
}

// ── Pendências de preço ao ativar um tamanho (C3) ──────────────────

export async function listTierIdsWithoutPrice(
  tx: TenantTx,
  gridId: string,
  sizeId: string,
): Promise<string[]> {
  const rows = await tx
    .selectFrom('menuTiers as tier')
    .select('tier.id')
    .where('tier.tenantId', '=', tx.tenantId)
    .where('tier.gridId', '=', gridId)
    .where((eb) =>
      eb.not(
        eb.exists(
          eb
            .selectFrom('menuTierPrices as price')
            .select('price.tierId')
            .whereRef('price.tenantId', '=', 'tier.tenantId')
            .whereRef('price.tierId', '=', 'tier.id')
            .where('price.sizeId', '=', sizeId),
        ),
      ),
    )
    .orderBy('tier.sort')
    .orderBy('tier.name')
    .orderBy('tier.id')
    .execute();
  return rows.map((row) => row.id);
}

/** Produtos ativos de categorias da grade, sem faixa e sem preço próprio no tamanho. */
export async function listProductIdsWithoutPrice(
  tx: TenantTx,
  gridId: string,
  sizeId: string,
): Promise<string[]> {
  const rows = await tx
    .selectFrom('menuProducts as product')
    .innerJoin('menuCategories as category', (join) =>
      join
        .onRef('category.tenantId', '=', 'product.tenantId')
        .onRef('category.id', '=', 'product.categoryId'),
    )
    .select('product.id')
    .where('product.tenantId', '=', tx.tenantId)
    .where('category.gridId', '=', gridId)
    .where('product.active', '=', true)
    .where('product.tierId', 'is', null)
    .where((eb) =>
      eb.not(
        eb.exists(
          eb
            .selectFrom('menuProductPrices as price')
            .select('price.productId')
            .whereRef('price.tenantId', '=', 'product.tenantId')
            .whereRef('price.productId', '=', 'product.id')
            .where('price.sizeId', '=', sizeId),
        ),
      ),
    )
    .orderBy('category.sort')
    .orderBy('product.name')
    .orderBy('product.id')
    .execute();
  return rows.map((row) => row.id);
}

/** Opções ativas de grupos ativos da grade, sem preço no tamanho. */
export async function listItemIdsWithoutPrice(
  tx: TenantTx,
  gridId: string,
  sizeId: string,
): Promise<string[]> {
  const rows = await tx
    .selectFrom('menuOptionItems as item')
    .innerJoin('menuOptionGroups as group', (join) =>
      join.onRef('group.tenantId', '=', 'item.tenantId').onRef('group.id', '=', 'item.groupId'),
    )
    .select('item.id')
    .where('item.tenantId', '=', tx.tenantId)
    .where('group.gridId', '=', gridId)
    .where('group.active', '=', true)
    .where('item.active', '=', true)
    .where((eb) =>
      eb.not(
        eb.exists(
          eb
            .selectFrom('menuOptionItemPrices as price')
            .select('price.itemId')
            .whereRef('price.tenantId', '=', 'item.tenantId')
            .whereRef('price.itemId', '=', 'item.id')
            .where('price.sizeId', '=', sizeId),
        ),
      ),
    )
    .orderBy('group.sort')
    .orderBy('group.name')
    .orderBy('group.id')
    .orderBy('item.sort')
    .orderBy('item.id')
    .execute();
  return rows.map((row) => row.id);
}
