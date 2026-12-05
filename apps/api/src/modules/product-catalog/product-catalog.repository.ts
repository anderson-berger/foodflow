// SQL do catálogo de produtos. Toda função recebe TenantTx (spec 000, 6.1).
import type { DB } from '@foodflow/db';
import { sql, type Insertable, type Selectable } from 'kysely';
import type { TenantTx } from '../../platform/db/with-tenant.js';

type Row<T extends keyof DB> = Omit<Insertable<DB[T]>, 'tenantId'>;

/** Um catálogo completo, com os ids já gerados. */
export interface ProductCatalogRows {
  categories: Row<'productCategories'>[];
  products: Row<'products'>[];
  variants: Row<'productVariants'>[];
  optionGroups: Row<'productOptionGroups'>[];
  optionItems: Row<'productOptionItems'>[];
  links: Row<'productOptionGroupLinks'>[];
}

/** Grava na ordem das chaves estrangeiras. Usado pelo seed e pelos testes. */
export async function insertProductCatalog(tx: TenantTx, rows: ProductCatalogRows): Promise<void> {
  const own = <T>(list: T[]) => list.map((row) => ({ ...row, tenantId: tx.tenantId }));
  // O insert do Kysely não aceita lista vazia, por isso cada tabela é testada.
  if (rows.categories.length > 0) {
    await tx.insertInto('productCategories').values(own(rows.categories)).execute();
  }
  if (rows.optionGroups.length > 0) {
    await tx.insertInto('productOptionGroups').values(own(rows.optionGroups)).execute();
  }
  if (rows.products.length > 0) {
    await tx.insertInto('products').values(own(rows.products)).execute();
  }
  if (rows.variants.length > 0) {
    await tx.insertInto('productVariants').values(own(rows.variants)).execute();
  }
  if (rows.optionItems.length > 0) {
    await tx.insertInto('productOptionItems').values(own(rows.optionItems)).execute();
  }
  if (rows.links.length > 0) {
    await tx.insertInto('productOptionGroupLinks').values(own(rows.links)).execute();
  }
}

/** O tenant já tem alguma categoria? O seed não mexe em quem tem. */
export async function hasCategories(tx: TenantTx): Promise<boolean> {
  const found = await tx
    .selectFrom('productCategories')
    .select('id')
    .where('tenantId', '=', tx.tenantId)
    .limit(1)
    .executeTakeFirst();
  return found !== undefined;
}

type Found<T extends keyof DB> = Selectable<DB[T]>;
type WithSoldOut<T> = T & { soldOutNow: boolean };

export interface VisibleCatalogRows {
  categories: Found<'productCategories'>[];
  products: WithSoldOut<Found<'products'>>[];
  variants: WithSoldOut<Found<'productVariants'>>[];
  optionGroups: Found<'productOptionGroups'>[];
  optionItems: WithSoldOut<Found<'productOptionItems'>>[];
  links: Found<'productOptionGroupLinks'>[];
}

/** O esgotado efetivo (D7), com o relógio do banco. */
const soldOutNow = (alias: string) =>
  sql<boolean>`${sql.ref(`${alias}.soldOut`)} and (${sql.ref(`${alias}.soldOutUntil`)} is null or ${sql.ref(`${alias}.soldOutUntil`)} > now())`.as(
    'soldOutNow',
  );

/**
 * Só o que está ativo, com o esgotado efetivo. A regra D1 (o que sobra de verdade) é do mapper.
 * As listas saem por (sort, name); as ligações, por sort. Uma consulta por tabela, em sequência.
 */
export async function loadVisibleCatalog(tx: TenantTx): Promise<VisibleCatalogRows> {
  const categories = await tx
    .selectFrom('productCategories')
    .selectAll()
    .where('tenantId', '=', tx.tenantId)
    .where('active', '=', true)
    .orderBy('sort')
    .orderBy('name')
    .execute();

  const products = await tx
    .selectFrom('products as product')
    .innerJoin('productCategories as category', (join) =>
      join
        .onRef('category.tenantId', '=', 'product.tenantId')
        .onRef('category.id', '=', 'product.categoryId'),
    )
    .selectAll('product')
    .select(soldOutNow('product'))
    .where('product.tenantId', '=', tx.tenantId)
    .where('product.active', '=', true)
    .where('category.active', '=', true)
    .orderBy('product.sort')
    .orderBy('product.name')
    .execute();

  const variants = await tx
    .selectFrom('productVariants as variant')
    .innerJoin('products as product', (join) =>
      join
        .onRef('product.tenantId', '=', 'variant.tenantId')
        .onRef('product.id', '=', 'variant.productId'),
    )
    .selectAll('variant')
    .select(soldOutNow('variant'))
    .where('variant.tenantId', '=', tx.tenantId)
    .where('variant.active', '=', true)
    .where('product.active', '=', true)
    .orderBy('variant.sort')
    .orderBy('variant.name')
    .execute();

  const optionGroups = await tx
    .selectFrom('productOptionGroups')
    .selectAll()
    .where('tenantId', '=', tx.tenantId)
    .where('active', '=', true)
    .orderBy('sort')
    .orderBy('name')
    .execute();

  const optionItems = await tx
    .selectFrom('productOptionItems as item')
    .innerJoin('productOptionGroups as group', (join) =>
      join.onRef('group.tenantId', '=', 'item.tenantId').onRef('group.id', '=', 'item.groupId'),
    )
    .selectAll('item')
    .select(soldOutNow('item'))
    .where('item.tenantId', '=', tx.tenantId)
    .where('item.active', '=', true)
    .where('group.active', '=', true)
    .orderBy('item.sort')
    .orderBy('item.name')
    .execute();

  const links = await tx
    .selectFrom('productOptionGroupLinks')
    .selectAll()
    .where('tenantId', '=', tx.tenantId)
    .orderBy('sort')
    .execute();

  return { categories, products, variants, optionGroups, optionItems, links };
}

// ── Admin (T04) ────────────────────────────────────────────────────

export type CategoryRow = Found<'productCategories'>;
export type ProductRow = WithSoldOut<Found<'products'>>;
export type VariantRow = WithSoldOut<Found<'productVariants'>>;
export type OptionGroupRow = Found<'productOptionGroups'>;
export type OptionItemRow = WithSoldOut<Found<'productOptionItems'>>;
export type LinkRow = Found<'productOptionGroupLinks'>;

/** Tudo do tenant, inativos inclusive, com o esgotado efetivo (D7). */
export interface FullProductCatalogRows {
  categories: CategoryRow[];
  products: ProductRow[];
  variants: VariantRow[];
  optionGroups: OptionGroupRow[];
  optionItems: OptionItemRow[];
  links: LinkRow[];
}

/** Os produtos do tenant por categoria (sort, name) e depois por (sort, name). */
const selectProducts = (tx: TenantTx) =>
  tx
    .selectFrom('products as product')
    .innerJoin('productCategories as category', (join) =>
      join
        .onRef('category.tenantId', '=', 'product.tenantId')
        .onRef('category.id', '=', 'product.categoryId'),
    )
    .selectAll('product')
    .select(soldOutNow('product'))
    .where('product.tenantId', '=', tx.tenantId)
    .orderBy('category.sort')
    .orderBy('category.name')
    .orderBy('product.sort')
    .orderBy('product.name');

const selectVariants = (tx: TenantTx) =>
  tx
    .selectFrom('productVariants as variant')
    .selectAll('variant')
    .select(soldOutNow('variant'))
    .where('variant.tenantId', '=', tx.tenantId)
    .orderBy('variant.sort')
    .orderBy('variant.name');

const selectLinks = (tx: TenantTx) =>
  tx
    .selectFrom('productOptionGroupLinks')
    .selectAll()
    .where('tenantId', '=', tx.tenantId)
    .orderBy('sort')
    .orderBy('groupId');

export function listCategories(tx: TenantTx): Promise<CategoryRow[]> {
  return tx
    .selectFrom('productCategories')
    .selectAll()
    .where('tenantId', '=', tx.tenantId)
    .orderBy('sort')
    .orderBy('name')
    .execute();
}

export async function loadFullProductCatalog(tx: TenantTx): Promise<FullProductCatalogRows> {
  const categories = await listCategories(tx);
  const products = await selectProducts(tx).execute();
  const variants = await selectVariants(tx).execute();
  const optionGroups = await tx
    .selectFrom('productOptionGroups')
    .selectAll()
    .where('tenantId', '=', tx.tenantId)
    .orderBy('sort')
    .orderBy('name')
    .execute();
  const optionItems = await tx
    .selectFrom('productOptionItems as item')
    .selectAll('item')
    .select(soldOutNow('item'))
    .where('item.tenantId', '=', tx.tenantId)
    .orderBy('item.sort')
    .orderBy('item.name')
    .execute();
  const links = await selectLinks(tx).execute();
  return { categories, products, variants, optionGroups, optionItems, links };
}

export interface ProductsWithChildren {
  products: ProductRow[];
  variants: VariantRow[];
  links: LinkRow[];
}

/** Os produtos pedidos, com variações e ligações, na ordem do catálogo. */
export async function loadProducts(tx: TenantTx, ids: string[]): Promise<ProductsWithChildren> {
  if (ids.length === 0) return { products: [], variants: [], links: [] };
  const products = await selectProducts(tx).where('product.id', 'in', ids).execute();
  const variants = await selectVariants(tx).where('variant.productId', 'in', ids).execute();
  const links = await selectLinks(tx).where('productId', 'in', ids).execute();
  return { products, variants, links };
}

/** Uma variação com o esgotado efetivo, para responder depois de gravar. */
export function findVariantRow(tx: TenantTx, id: string): Promise<VariantRow | undefined> {
  return selectVariants(tx).where('variant.id', '=', id).executeTakeFirst();
}

export function listVariants(tx: TenantTx, ids: string[]): Promise<VariantRow[]> {
  return selectVariants(tx).where('variant.id', 'in', ids).execute();
}

/**
 * Advisory lock do tenant, solto no fim da transação (spec 004, 9.2). Cobre o limite (D11),
 * as variações ativas (D2) e a ordem (D10). Chave própria, para não esperar a pizza.
 */
export async function lockProductCatalogRows(tx: TenantTx): Promise<void> {
  const key = `product-catalog:${tx.tenantId}`;
  await sql`select pg_advisory_xact_lock(hashtextextended(${key}, 0))`.execute(tx);
}

type CountedTable = 'productCategories' | 'products' | 'productOptionGroups' | 'productOptionItems';

const countOf = async (tx: TenantTx, table: CountedTable): Promise<number> => {
  const { total } = await tx
    .selectFrom(table)
    .select((eb) => eb.fn.countAll().as('total'))
    .where('tenantId', '=', tx.tenantId)
    .executeTakeFirstOrThrow();
  return Number(total);
};

/** Conta também os inativos. */
export const countCategories = (tx: TenantTx) => countOf(tx, 'productCategories');
export const countProducts = (tx: TenantTx) => countOf(tx, 'products');
export const countGroups = (tx: TenantTx) => countOf(tx, 'productOptionGroups');
/** Somando todos os grupos. */
export const countItems = (tx: TenantTx) => countOf(tx, 'productOptionItems');

export async function countVariants(tx: TenantTx, productId: string): Promise<number> {
  const { total } = await tx
    .selectFrom('productVariants')
    .select((eb) => eb.fn.countAll().as('total'))
    .where('tenantId', '=', tx.tenantId)
    .where('productId', '=', productId)
    .executeTakeFirstOrThrow();
  return Number(total);
}

/** Variações ativas do produto, sem contar a que tem o id `except`. */
export async function countActiveVariants(
  tx: TenantTx,
  productId: string,
  except?: string,
): Promise<number> {
  let query = tx
    .selectFrom('productVariants')
    .select((eb) => eb.fn.countAll().as('total'))
    .where('tenantId', '=', tx.tenantId)
    .where('productId', '=', productId)
    .where('active', '=', true);
  if (except) query = query.where('id', '!=', except);
  return Number((await query.executeTakeFirstOrThrow()).total);
}

/** O próximo sort de uma lista: o maior mais 1, ou 0 se estiver vazia (D10). */
const nextOf = (max: number | null | undefined) =>
  max === null || max === undefined ? 0 : max + 1;

export async function nextCategorySort(tx: TenantTx): Promise<number> {
  const row = await tx
    .selectFrom('productCategories')
    .select((eb) => eb.fn.max('sort').as('max'))
    .where('tenantId', '=', tx.tenantId)
    .executeTakeFirstOrThrow();
  return nextOf(row.max);
}

export async function nextProductSort(tx: TenantTx, categoryId: string): Promise<number> {
  const row = await tx
    .selectFrom('products')
    .select((eb) => eb.fn.max('sort').as('max'))
    .where('tenantId', '=', tx.tenantId)
    .where('categoryId', '=', categoryId)
    .executeTakeFirstOrThrow();
  return nextOf(row.max);
}

export async function nextVariantSort(tx: TenantTx, productId: string): Promise<number> {
  const row = await tx
    .selectFrom('productVariants')
    .select((eb) => eb.fn.max('sort').as('max'))
    .where('tenantId', '=', tx.tenantId)
    .where('productId', '=', productId)
    .executeTakeFirstOrThrow();
  return nextOf(row.max);
}

export interface CategoryChanges {
  name?: string | undefined;
  active?: boolean | undefined;
}

export interface ProductChanges {
  categoryId?: string | undefined;
  name?: string | undefined;
  description?: string | undefined;
  featured?: boolean | undefined;
  active?: boolean | undefined;
  sort?: number | undefined;
}

export interface VariantChanges {
  name?: string | undefined;
  priceCents?: number | undefined;
  active?: boolean | undefined;
}

export function insertCategory(tx: TenantTx, row: Row<'productCategories'>): Promise<CategoryRow> {
  return tx
    .insertInto('productCategories')
    .values({ ...row, tenantId: tx.tenantId })
    .returningAll()
    .executeTakeFirstOrThrow();
}

export function findCategory(tx: TenantTx, id: string): Promise<CategoryRow | undefined> {
  return tx
    .selectFrom('productCategories')
    .selectAll()
    .where('tenantId', '=', tx.tenantId)
    .where('id', '=', id)
    .executeTakeFirst();
}

/** Devolve undefined se nenhuma linha tinha esse id e essa versão. */
export function updateCategory(
  tx: TenantTx,
  id: string,
  version: number,
  changes: CategoryChanges,
): Promise<CategoryRow | undefined> {
  return tx
    .updateTable('productCategories')
    .set({ ...changes, version: version + 1, updatedAt: sql<Date>`now()` })
    .where('tenantId', '=', tx.tenantId)
    .where('id', '=', id)
    .where('version', '=', version)
    .returningAll()
    .executeTakeFirst();
}

export async function insertProduct(tx: TenantTx, row: Row<'products'>): Promise<void> {
  await tx
    .insertInto('products')
    .values({ ...row, tenantId: tx.tenantId })
    .execute();
}

export function findProduct(tx: TenantTx, id: string): Promise<Found<'products'> | undefined> {
  return tx
    .selectFrom('products')
    .selectAll()
    .where('tenantId', '=', tx.tenantId)
    .where('id', '=', id)
    .executeTakeFirst();
}

/** Trava a linha até o fim da transação. */
export function findProductForUpdate(
  tx: TenantTx,
  id: string,
): Promise<Found<'products'> | undefined> {
  return tx
    .selectFrom('products')
    .selectAll()
    .where('tenantId', '=', tx.tenantId)
    .where('id', '=', id)
    .forUpdate()
    .executeTakeFirst();
}

/** Grava (ou zera) a chave da foto e soma 1 no version. A linha já foi travada. */
export async function setProductPhotoKey(
  tx: TenantTx,
  id: string,
  photoKey: string | null,
): Promise<void> {
  await tx
    .updateTable('products')
    .set({ photoKey, version: sql<number>`version + 1`, updatedAt: sql<Date>`now()` })
    .where('tenantId', '=', tx.tenantId)
    .where('id', '=', id)
    .execute();
}

/** Devolve se alguma linha mudou: false = versão antiga ou id inexistente. */
export async function updateProduct(
  tx: TenantTx,
  id: string,
  version: number,
  changes: ProductChanges,
): Promise<boolean> {
  const updated = await tx
    .updateTable('products')
    .set({ ...changes, version: version + 1, updatedAt: sql<Date>`now()` })
    .where('tenantId', '=', tx.tenantId)
    .where('id', '=', id)
    .where('version', '=', version)
    .returning('id')
    .executeTakeFirst();
  return updated !== undefined;
}

export async function insertVariants(tx: TenantTx, rows: Row<'productVariants'>[]): Promise<void> {
  await tx
    .insertInto('productVariants')
    .values(rows.map((row) => ({ ...row, tenantId: tx.tenantId })))
    .execute();
}

export function findVariant(
  tx: TenantTx,
  id: string,
): Promise<Found<'productVariants'> | undefined> {
  return tx
    .selectFrom('productVariants')
    .selectAll()
    .where('tenantId', '=', tx.tenantId)
    .where('id', '=', id)
    .executeTakeFirst();
}

/** Devolve se alguma linha mudou: false = versão antiga ou id inexistente. */
export async function updateVariant(
  tx: TenantTx,
  id: string,
  version: number,
  changes: VariantChanges,
): Promise<boolean> {
  const updated = await tx
    .updateTable('productVariants')
    .set({ ...changes, version: version + 1, updatedAt: sql<Date>`now()` })
    .where('tenantId', '=', tx.tenantId)
    .where('id', '=', id)
    .where('version', '=', version)
    .returning('id')
    .executeTakeFirst();
  return updated !== undefined;
}

/** Os ids de uma lista, para conferir a D10. A ordem não importa. */
export async function listCategoryIds(tx: TenantTx): Promise<string[]> {
  const rows = await tx
    .selectFrom('productCategories')
    .select('id')
    .where('tenantId', '=', tx.tenantId)
    .execute();
  return rows.map((row) => row.id);
}

export async function listProductIds(tx: TenantTx, categoryId: string): Promise<string[]> {
  const rows = await tx
    .selectFrom('products')
    .select('id')
    .where('tenantId', '=', tx.tenantId)
    .where('categoryId', '=', categoryId)
    .execute();
  return rows.map((row) => row.id);
}

export async function listVariantIds(tx: TenantTx, productId: string): Promise<string[]> {
  const rows = await tx
    .selectFrom('productVariants')
    .select('id')
    .where('tenantId', '=', tx.tenantId)
    .where('productId', '=', productId)
    .execute();
  return rows.map((row) => row.id);
}

type OrderedTable =
  | 'productCategories'
  | 'products'
  | 'productVariants'
  | 'productOptionGroups'
  | 'productOptionItems';

/** sort = posição, um UPDATE por id. Não mexe no version; o updated_at muda. */
export async function writeOrder(tx: TenantTx, table: OrderedTable, ids: string[]): Promise<void> {
  for (const [position, id] of ids.entries()) {
    await tx
      .updateTable(table)
      .set({ sort: position, updatedAt: sql<Date>`now()` })
      .where('tenantId', '=', tx.tenantId)
      .where('id', '=', id)
      .execute();
  }
}

// ── Grupos, opções e ligação (T05) ─────────────────────────────────

export interface GroupChanges {
  name?: string | undefined;
  minSelect?: number | undefined;
  maxSelect?: number | undefined;
  active?: boolean | undefined;
}

export interface ItemChanges {
  name?: string | undefined;
  priceCents?: number | undefined;
  active?: boolean | undefined;
}

export async function nextGroupSort(tx: TenantTx): Promise<number> {
  const row = await tx
    .selectFrom('productOptionGroups')
    .select((eb) => eb.fn.max('sort').as('max'))
    .where('tenantId', '=', tx.tenantId)
    .executeTakeFirstOrThrow();
  return nextOf(row.max);
}

export async function nextItemSort(tx: TenantTx, groupId: string): Promise<number> {
  const row = await tx
    .selectFrom('productOptionItems')
    .select((eb) => eb.fn.max('sort').as('max'))
    .where('tenantId', '=', tx.tenantId)
    .where('groupId', '=', groupId)
    .executeTakeFirstOrThrow();
  return nextOf(row.max);
}

export function insertGroup(
  tx: TenantTx,
  row: Row<'productOptionGroups'>,
): Promise<OptionGroupRow> {
  return tx
    .insertInto('productOptionGroups')
    .values({ ...row, tenantId: tx.tenantId })
    .returningAll()
    .executeTakeFirstOrThrow();
}

export function findGroup(tx: TenantTx, id: string): Promise<OptionGroupRow | undefined> {
  return tx
    .selectFrom('productOptionGroups')
    .selectAll()
    .where('tenantId', '=', tx.tenantId)
    .where('id', '=', id)
    .executeTakeFirst();
}

/** Devolve undefined se nenhuma linha tinha esse id e essa versão. */
export function updateGroup(
  tx: TenantTx,
  id: string,
  version: number,
  changes: GroupChanges,
): Promise<OptionGroupRow | undefined> {
  return tx
    .updateTable('productOptionGroups')
    .set({ ...changes, version: version + 1, updatedAt: sql<Date>`now()` })
    .where('tenantId', '=', tx.tenantId)
    .where('id', '=', id)
    .where('version', '=', version)
    .returningAll()
    .executeTakeFirst();
}

/** Todos os grupos do tenant, por (sort, name). */
export function listGroups(tx: TenantTx): Promise<OptionGroupRow[]> {
  return tx
    .selectFrom('productOptionGroups')
    .selectAll()
    .where('tenantId', '=', tx.tenantId)
    .orderBy('sort')
    .orderBy('name')
    .execute();
}

export async function listGroupIds(tx: TenantTx): Promise<string[]> {
  const rows = await tx
    .selectFrom('productOptionGroups')
    .select('id')
    .where('tenantId', '=', tx.tenantId)
    .execute();
  return rows.map((row) => row.id);
}

/** Os ids que existem neste tenant, entre os pedidos. */
export async function findGroupIds(tx: TenantTx, ids: string[]): Promise<string[]> {
  if (ids.length === 0) return [];
  const rows = await tx
    .selectFrom('productOptionGroups')
    .select('id')
    .where('tenantId', '=', tx.tenantId)
    .where('id', 'in', ids)
    .execute();
  return rows.map((row) => row.id);
}

const selectItems = (tx: TenantTx) =>
  tx
    .selectFrom('productOptionItems as item')
    .selectAll('item')
    .select(soldOutNow('item'))
    .where('item.tenantId', '=', tx.tenantId)
    .orderBy('item.sort')
    .orderBy('item.name');

/** As opções de um grupo, inativas inclusive, com o esgotado efetivo. */
export function listGroupItems(tx: TenantTx, groupId: string): Promise<OptionItemRow[]> {
  return selectItems(tx).where('item.groupId', '=', groupId).execute();
}

/** As opções do tenant, de todos os grupos. */
export function listAllItems(tx: TenantTx): Promise<OptionItemRow[]> {
  return selectItems(tx).execute();
}

export function findItemRow(tx: TenantTx, id: string): Promise<OptionItemRow | undefined> {
  return selectItems(tx).where('item.id', '=', id).executeTakeFirst();
}

export async function listItemIds(tx: TenantTx, groupId: string): Promise<string[]> {
  const rows = await tx
    .selectFrom('productOptionItems')
    .select('id')
    .where('tenantId', '=', tx.tenantId)
    .where('groupId', '=', groupId)
    .execute();
  return rows.map((row) => row.id);
}

export async function countActiveItems(tx: TenantTx, groupId: string): Promise<number> {
  const { total } = await tx
    .selectFrom('productOptionItems')
    .select((eb) => eb.fn.countAll().as('total'))
    .where('tenantId', '=', tx.tenantId)
    .where('groupId', '=', groupId)
    .where('active', '=', true)
    .executeTakeFirstOrThrow();
  return Number(total);
}

export async function insertItem(tx: TenantTx, row: Row<'productOptionItems'>): Promise<void> {
  await tx
    .insertInto('productOptionItems')
    .values({ ...row, tenantId: tx.tenantId })
    .execute();
}

export function findItem(
  tx: TenantTx,
  id: string,
): Promise<Found<'productOptionItems'> | undefined> {
  return tx
    .selectFrom('productOptionItems')
    .selectAll()
    .where('tenantId', '=', tx.tenantId)
    .where('id', '=', id)
    .executeTakeFirst();
}

/** Devolve se alguma linha mudou: false = versão antiga ou id inexistente. */
export async function updateItem(
  tx: TenantTx,
  id: string,
  version: number,
  changes: ItemChanges,
): Promise<boolean> {
  const updated = await tx
    .updateTable('productOptionItems')
    .set({ ...changes, version: version + 1, updatedAt: sql<Date>`now()` })
    .where('tenantId', '=', tx.tenantId)
    .where('id', '=', id)
    .where('version', '=', version)
    .returning('id')
    .executeTakeFirst();
  return updated !== undefined;
}

/** Apaga as ligações do produto e grava as novas, com sort = posição. Não mexe no produto. */
export async function replaceProductLinks(
  tx: TenantTx,
  productId: string,
  groupIds: string[],
): Promise<void> {
  await tx
    .deleteFrom('productOptionGroupLinks')
    .where('tenantId', '=', tx.tenantId)
    .where('productId', '=', productId)
    .execute();
  if (groupIds.length === 0) return;
  await tx
    .insertInto('productOptionGroupLinks')
    .values(groupIds.map((groupId, sort) => ({ tenantId: tx.tenantId, productId, groupId, sort })))
    .execute();
}

// ── Esgotado (spec 004, 9.3) ───────────────────────────────────────

type SoldOutTable = 'products' | 'productVariants' | 'productOptionItems';

/** Não mexe no version (decisão 89). Devolve false se o id não existe neste tenant. */
async function writeSoldOut(
  tx: TenantTx,
  table: SoldOutTable,
  id: string,
  soldOut: boolean,
  until: Date | null,
): Promise<boolean> {
  const updated = await tx
    .updateTable(table)
    .set({ soldOut, soldOutUntil: soldOut ? until : null, updatedAt: sql<Date>`now()` })
    .where('tenantId', '=', tx.tenantId)
    .where('id', '=', id)
    .returning('id')
    .executeTakeFirst();
  return updated !== undefined;
}

export const setProductSoldOut = (tx: TenantTx, id: string, soldOut: boolean, until: Date | null) =>
  writeSoldOut(tx, 'products', id, soldOut, until);

export const setVariantSoldOut = (tx: TenantTx, id: string, soldOut: boolean, until: Date | null) =>
  writeSoldOut(tx, 'productVariants', id, soldOut, until);

export const setProductOptionItemSoldOut = (
  tx: TenantTx,
  id: string,
  soldOut: boolean,
  until: Date | null,
) => writeSoldOut(tx, 'productOptionItems', id, soldOut, until);
