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
