// Leitura do cardápio para a loja (spec 013, seção 6). Toda função recebe TenantTx (spec 000, 6.1).
import type { DB } from '@foodflow/db';
import { sql, type Selectable } from 'kysely';
import type { TenantTx } from '../../platform/db/with-tenant.js';

type Found<T extends keyof DB> = Selectable<DB[T]>;
type WithSoldOut<T> = T & { soldOutNow: boolean };

/** O que está ativo, com o esgotado efetivo. Quem decide a visibilidade é o mapper. */
export interface MenuRows {
  grids: Found<'menuSizeGrids'>[];
  sizes: Found<'menuSizes'>[];
  tierPrices: Found<'menuTierPrices'>[];
  categories: Found<'menuCategories'>[];
  products: WithSoldOut<Found<'menuProducts'>>[];
  productPrices: Found<'menuProductPrices'>[];
  variants: WithSoldOut<Found<'menuVariants'>>[];
  ingredients: { productId: string; name: string }[];
  groups: Found<'menuOptionGroups'>[];
  items: WithSoldOut<Found<'menuOptionItems'>>[];
  itemPrices: Found<'menuOptionItemPrices'>[];
  links: Found<'menuOptionGroupLinks'>[];
}

/** O esgotado efetivo, com o relógio do banco. */
const soldOutNow = (alias: string) =>
  sql<boolean>`${sql.ref(`${alias}.soldOut`)} and (${sql.ref(`${alias}.soldOutUntil`)} is null or ${sql.ref(`${alias}.soldOutUntil`)} > now())`.as(
    'soldOutNow',
  );

/**
 * Uma consulta por tabela, em sequência. As listas saem por (sort, name); as ligações e os
 * ingredientes, por sort. A opção de combo não tem nome: o mapper ordena pelo nome composto.
 */
export async function loadMenuRows(tx: TenantTx): Promise<MenuRows> {
  const grids = await tx
    .selectFrom('menuSizeGrids')
    .selectAll()
    .where('tenantId', '=', tx.tenantId)
    .orderBy('sort')
    .orderBy('name')
    .execute();

  const sizes = await tx
    .selectFrom('menuSizes')
    .selectAll()
    .where('tenantId', '=', tx.tenantId)
    .where('active', '=', true)
    .orderBy('sort')
    .orderBy('name')
    .execute();

  const tierPrices = await tx
    .selectFrom('menuTierPrices')
    .selectAll()
    .where('tenantId', '=', tx.tenantId)
    .execute();

  const categories = await tx
    .selectFrom('menuCategories')
    .selectAll()
    .where('tenantId', '=', tx.tenantId)
    .where('active', '=', true)
    .orderBy('sort')
    .orderBy('name')
    .execute();

  const products = await tx
    .selectFrom('menuProducts')
    .selectAll()
    .select(soldOutNow('menuProducts'))
    .where('tenantId', '=', tx.tenantId)
    .where('active', '=', true)
    .execute();

  const productPrices = await tx
    .selectFrom('menuProductPrices')
    .selectAll()
    .where('tenantId', '=', tx.tenantId)
    .execute();

  const variants = await tx
    .selectFrom('menuVariants')
    .selectAll()
    .select(soldOutNow('menuVariants'))
    .where('tenantId', '=', tx.tenantId)
    .where('active', '=', true)
    .orderBy('sort')
    .orderBy('name')
    .execute();

  const ingredients = await tx
    .selectFrom('menuProductIngredients as link')
    .innerJoin('menuIngredients as ingredient', (join) =>
      join
        .onRef('ingredient.tenantId', '=', 'link.tenantId')
        .onRef('ingredient.id', '=', 'link.ingredientId'),
    )
    .select(['link.productId', 'ingredient.name'])
    .where('link.tenantId', '=', tx.tenantId)
    .orderBy('link.sort')
    .orderBy('ingredient.name')
    .execute();

  const groups = await tx
    .selectFrom('menuOptionGroups')
    .selectAll()
    .where('tenantId', '=', tx.tenantId)
    .where('active', '=', true)
    .orderBy('sort')
    .orderBy('name')
    .execute();

  const items = await tx
    .selectFrom('menuOptionItems')
    .selectAll()
    .select(soldOutNow('menuOptionItems'))
    .where('tenantId', '=', tx.tenantId)
    .where('active', '=', true)
    .orderBy('sort')
    .orderBy('id')
    .execute();

  const itemPrices = await tx
    .selectFrom('menuOptionItemPrices')
    .selectAll()
    .where('tenantId', '=', tx.tenantId)
    .execute();

  const links = await tx
    .selectFrom('menuOptionGroupLinks')
    .selectAll()
    .where('tenantId', '=', tx.tenantId)
    .orderBy('sort')
    .orderBy('id')
    .execute();

  return {
    grids,
    sizes,
    tierPrices,
    categories,
    products,
    productPrices,
    variants,
    ingredients,
    groups,
    items,
    itemPrices,
    links,
  };
}
