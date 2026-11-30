// SQL do catálogo de pizza. Toda função recebe TenantTx (spec 000, 6.1).
import type { DB } from '@foodflow/db';
import { sql, type Insertable, type Selectable } from 'kysely';
import type { TenantTx } from '../../platform/db/with-tenant.js';

type Row<T extends keyof DB> = Omit<Insertable<DB[T]>, 'tenantId'>;

/** Um catálogo completo, com os ids já gerados. */
export interface PizzaCatalogRows {
  sizes: Row<'pizzaSizes'>[];
  tiers: Row<'priceTiers'>[];
  tierPrices: Row<'priceTierPrices'>[];
  flavors: Row<'pizzaFlavors'>[];
  optionGroups: Row<'optionGroups'>[];
  optionItems: Row<'optionItems'>[];
  optionItemPrices: Row<'optionItemPrices'>[];
  /** Sem settings, nenhuma linha: valem os padrões. */
  settings?: Row<'pizzaSettings'> | undefined;
}

/** Grava na ordem das chaves estrangeiras. Usado pelo seed e pelos testes. */
export async function insertPizzaCatalog(tx: TenantTx, rows: PizzaCatalogRows): Promise<void> {
  const own = <T>(list: T[]) => list.map((row) => ({ ...row, tenantId: tx.tenantId }));
  // O insert do Kysely não aceita lista vazia, por isso cada tabela é testada.
  if (rows.sizes.length > 0) {
    await tx.insertInto('pizzaSizes').values(own(rows.sizes)).execute();
  }
  if (rows.tiers.length > 0) {
    await tx.insertInto('priceTiers').values(own(rows.tiers)).execute();
  }
  if (rows.tierPrices.length > 0) {
    await tx.insertInto('priceTierPrices').values(own(rows.tierPrices)).execute();
  }
  if (rows.flavors.length > 0) {
    await tx.insertInto('pizzaFlavors').values(own(rows.flavors)).execute();
  }
  if (rows.optionGroups.length > 0) {
    await tx.insertInto('optionGroups').values(own(rows.optionGroups)).execute();
  }
  if (rows.optionItems.length > 0) {
    await tx.insertInto('optionItems').values(own(rows.optionItems)).execute();
  }
  if (rows.optionItemPrices.length > 0) {
    await tx.insertInto('optionItemPrices').values(own(rows.optionItemPrices)).execute();
  }
  if (rows.settings) {
    await tx
      .insertInto('pizzaSettings')
      .values({ ...rows.settings, tenantId: tx.tenantId })
      .execute();
  }
}

type Found<T extends keyof DB> = Selectable<DB[T]>;
type FoundPrice = { sizeId: string; priceCents: number };

export interface ActiveCatalogRows {
  sizes: Found<'pizzaSizes'>[];
  tiers: Found<'priceTiers'>[];
  tierPrices: (FoundPrice & { tierId: string })[];
  flavors: Found<'pizzaFlavors'>[];
  optionGroups: Found<'optionGroups'>[];
  optionItems: Found<'optionItems'>[];
  optionItemPrices: (FoundPrice & { itemId: string })[];
  settings: Found<'pizzaSettings'> | undefined;
}

/**
 * Só o que a loja pode vender: itens ativos, opções de grupos ativos e preços de tamanhos
 * ativos. As listas saem por (sort, name). Uma consulta por tabela, em sequência.
 */
export async function loadActiveCatalog(tx: TenantTx): Promise<ActiveCatalogRows> {
  const sizes = await tx
    .selectFrom('pizzaSizes')
    .selectAll()
    .where('tenantId', '=', tx.tenantId)
    .where('active', '=', true)
    .orderBy('sort')
    .orderBy('name')
    .execute();

  // Faixa não tem active: ela não é desativada (spec 001, seção 8).
  const tiers = await tx
    .selectFrom('priceTiers')
    .selectAll()
    .where('tenantId', '=', tx.tenantId)
    .orderBy('sort')
    .orderBy('name')
    .execute();

  const tierPrices = await tx
    .selectFrom('priceTierPrices as price')
    .innerJoin('pizzaSizes as size', (join) =>
      join.onRef('size.tenantId', '=', 'price.tenantId').onRef('size.id', '=', 'price.sizeId'),
    )
    .select(['price.tierId', 'price.sizeId', 'price.priceCents'])
    .where('price.tenantId', '=', tx.tenantId)
    .where('size.active', '=', true)
    .orderBy('size.sort')
    .orderBy('size.name')
    .execute();

  const flavors = await tx
    .selectFrom('pizzaFlavors')
    .selectAll()
    .where('tenantId', '=', tx.tenantId)
    .where('active', '=', true)
    .orderBy('sort')
    .orderBy('name')
    .execute();

  const optionGroups = await tx
    .selectFrom('optionGroups')
    .selectAll()
    .where('tenantId', '=', tx.tenantId)
    .where('active', '=', true)
    .orderBy('sort')
    .orderBy('name')
    .execute();

  const optionItems = await tx
    .selectFrom('optionItems as item')
    .innerJoin('optionGroups as group', (join) =>
      join.onRef('group.tenantId', '=', 'item.tenantId').onRef('group.id', '=', 'item.groupId'),
    )
    .selectAll('item')
    .where('item.tenantId', '=', tx.tenantId)
    .where('item.active', '=', true)
    .where('group.active', '=', true)
    .orderBy('item.sort')
    .orderBy('item.name')
    .execute();

  const optionItemPrices = await tx
    .selectFrom('optionItemPrices as price')
    .innerJoin('optionItems as item', (join) =>
      join.onRef('item.tenantId', '=', 'price.tenantId').onRef('item.id', '=', 'price.itemId'),
    )
    .innerJoin('optionGroups as group', (join) =>
      join.onRef('group.tenantId', '=', 'item.tenantId').onRef('group.id', '=', 'item.groupId'),
    )
    .innerJoin('pizzaSizes as size', (join) =>
      join.onRef('size.tenantId', '=', 'price.tenantId').onRef('size.id', '=', 'price.sizeId'),
    )
    .select(['price.itemId', 'price.sizeId', 'price.priceCents'])
    .where('price.tenantId', '=', tx.tenantId)
    .where('item.active', '=', true)
    .where('group.active', '=', true)
    .where('size.active', '=', true)
    .orderBy('size.sort')
    .orderBy('size.name')
    .execute();

  const settings = await findSettings(tx);

  return {
    sizes,
    tiers,
    tierPrices,
    flavors,
    optionGroups,
    optionItems,
    optionItemPrices,
    settings,
  };
}

/** Tudo do tenant, para o admin: inclusive os inativos e os preços de todos os tamanhos. */
export async function loadFullCatalog(tx: TenantTx): Promise<ActiveCatalogRows> {
  const sizes = await tx
    .selectFrom('pizzaSizes')
    .selectAll()
    .where('tenantId', '=', tx.tenantId)
    .orderBy('sort')
    .orderBy('name')
    .orderBy('id')
    .execute();

  const tiers = await tx
    .selectFrom('priceTiers')
    .selectAll()
    .where('tenantId', '=', tx.tenantId)
    .orderBy('sort')
    .orderBy('name')
    .orderBy('id')
    .execute();

  const tierPrices = await tx
    .selectFrom('priceTierPrices as price')
    .innerJoin('pizzaSizes as size', (join) =>
      join.onRef('size.tenantId', '=', 'price.tenantId').onRef('size.id', '=', 'price.sizeId'),
    )
    .select(['price.tierId', 'price.sizeId', 'price.priceCents'])
    .where('price.tenantId', '=', tx.tenantId)
    .orderBy('size.sort')
    .orderBy('size.name')
    .orderBy('size.id')
    .execute();

  const flavors = await tx
    .selectFrom('pizzaFlavors')
    .selectAll()
    .where('tenantId', '=', tx.tenantId)
    .orderBy('sort')
    .orderBy('name')
    .orderBy('id')
    .execute();

  const optionGroups = await tx
    .selectFrom('optionGroups')
    .selectAll()
    .where('tenantId', '=', tx.tenantId)
    .orderBy('sort')
    .orderBy('name')
    .orderBy('id')
    .execute();

  const optionItems = await tx
    .selectFrom('optionItems')
    .selectAll()
    .where('tenantId', '=', tx.tenantId)
    .orderBy('sort')
    .orderBy('name')
    .orderBy('id')
    .execute();

  const optionItemPrices = await tx
    .selectFrom('optionItemPrices as price')
    .innerJoin('pizzaSizes as size', (join) =>
      join.onRef('size.tenantId', '=', 'price.tenantId').onRef('size.id', '=', 'price.sizeId'),
    )
    .select(['price.itemId', 'price.sizeId', 'price.priceCents'])
    .where('price.tenantId', '=', tx.tenantId)
    .orderBy('size.sort')
    .orderBy('size.name')
    .orderBy('size.id')
    .execute();

  const settings = await findSettings(tx);

  return {
    sizes,
    tiers,
    tierPrices,
    flavors,
    optionGroups,
    optionItems,
    optionItemPrices,
    settings,
  };
}

export type SettingsRow = Found<'pizzaSettings'>;

/** Os três campos editáveis de pizza_settings. */
export type SettingsValues = Pick<
  SettingsRow,
  'pricingRule' | 'fractionOptionPricing' | 'allowMixedCategories'
>;

export function findSettings(tx: TenantTx): Promise<SettingsRow | undefined> {
  return tx
    .selectFrom('pizzaSettings')
    .selectAll()
    .where('tenantId', '=', tx.tenantId)
    .executeTakeFirst();
}

/** Cria a linha com version 1. Devolve undefined se o tenant já tinha uma. */
export function insertSettings(
  tx: TenantTx,
  values: SettingsValues,
): Promise<SettingsRow | undefined> {
  return tx
    .insertInto('pizzaSettings')
    .values({ ...values, tenantId: tx.tenantId })
    .onConflict((conflict) => conflict.column('tenantId').doNothing())
    .returningAll()
    .executeTakeFirst();
}

/** Devolve undefined se não havia linha com essa versão. */
export function updateSettings(
  tx: TenantTx,
  version: number,
  values: SettingsValues,
): Promise<SettingsRow | undefined> {
  return tx
    .updateTable('pizzaSettings')
    .set({ ...values, version: version + 1, updatedAt: sql<Date>`now()` })
    .where('tenantId', '=', tx.tenantId)
    .where('version', '=', version)
    .returningAll()
    .executeTakeFirst();
}
