// SQL do catálogo de pizza. Toda função recebe TenantTx (spec 000, 6.1).
import type { DB } from '@foodflow/db';
import { sql, type Insertable, type Selectable } from 'kysely';
import type { TenantTx } from '../../platform/db/with-tenant.js';

type Row<T extends keyof DB> = Omit<Insertable<DB[T]>, 'tenantId'>;

/** O esgotado efetivo (spec 004, D7), com o relógio do banco, não o do ctx.clock. */
const soldOutNow = (alias: string) =>
  sql<boolean>`${sql.ref(`${alias}.soldOut`)} and (${sql.ref(`${alias}.soldOutUntil`)} is null or ${sql.ref(`${alias}.soldOutUntil`)} > now())`.as(
    'soldOutNow',
  );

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
type WithSoldOut<T> = T & { soldOutNow: boolean };
type FoundPrice = { sizeId: string; priceCents: number };

export interface ActiveCatalogRows {
  sizes: Found<'pizzaSizes'>[];
  tiers: Found<'priceTiers'>[];
  tierPrices: (FoundPrice & { tierId: string })[];
  flavors: WithSoldOut<Found<'pizzaFlavors'>>[];
  optionGroups: Found<'optionGroups'>[];
  optionItems: WithSoldOut<Found<'optionItems'>>[];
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
    .select(soldOutNow('pizzaFlavors'))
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
    .select(soldOutNow('item'))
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
    .select(soldOutNow('pizzaFlavors'))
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
    .select(soldOutNow('optionItems'))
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

// ── Tamanhos e faixas ──────────────────────────────────────────────

type CountedTable = 'pizzaSizes' | 'priceTiers' | 'pizzaFlavors' | 'optionGroups' | 'optionItems';

const countOf = async (tx: TenantTx, table: CountedTable): Promise<number> => {
  const { total } = await tx
    .selectFrom(table)
    .select((eb) => eb.fn.countAll().as('total'))
    .where('tenantId', '=', tx.tenantId)
    .executeTakeFirstOrThrow();
  return Number(total);
};

/** Conta também os inativos. */
export const countSizes = (tx: TenantTx) => countOf(tx, 'pizzaSizes');
export const countTiers = (tx: TenantTx) => countOf(tx, 'priceTiers');
export const countFlavors = (tx: TenantTx) => countOf(tx, 'pizzaFlavors');
export const countGroups = (tx: TenantTx) => countOf(tx, 'optionGroups');
/** Somando todos os grupos. */
export const countItems = (tx: TenantTx) => countOf(tx, 'optionItems');

export type SizeRow = Found<'pizzaSizes'>;
export type TierRow = Found<'priceTiers'>;

/** Um campo ausente ou undefined não muda. */
export interface SizeChanges {
  name?: string | undefined;
  diameterCm?: number | null | undefined;
  slices?: number | undefined;
  maxFlavors?: number | undefined;
  sort?: number | undefined;
  active?: boolean | undefined;
}

export interface TierChanges {
  name?: string | undefined;
  sort?: number | undefined;
}

export function insertSize(tx: TenantTx, size: Row<'pizzaSizes'>): Promise<SizeRow> {
  return tx
    .insertInto('pizzaSizes')
    .values({ ...size, tenantId: tx.tenantId })
    .returningAll()
    .executeTakeFirstOrThrow();
}

export function findSize(tx: TenantTx, id: string): Promise<SizeRow | undefined> {
  return tx
    .selectFrom('pizzaSizes')
    .selectAll()
    .where('tenantId', '=', tx.tenantId)
    .where('id', '=', id)
    .executeTakeFirst();
}

/** Devolve undefined se nenhuma linha tinha esse id e essa versão. */
export function updateSize(
  tx: TenantTx,
  id: string,
  version: number,
  changes: SizeChanges,
): Promise<SizeRow | undefined> {
  return tx
    .updateTable('pizzaSizes')
    .set({ ...changes, version: version + 1, updatedAt: sql<Date>`now()` })
    .where('tenantId', '=', tx.tenantId)
    .where('id', '=', id)
    .where('version', '=', version)
    .returningAll()
    .executeTakeFirst();
}

/**
 * Advisory lock do tenant, solto no fim da transação. Não depende de nenhuma linha, então
 * vale também para a loja que ainda não tem tamanho. Uma colisão do hash entre dois
 * tenants só faria um esperar o outro.
 */
export async function lockTenantCatalog(tx: TenantTx): Promise<void> {
  const key = `pizza-catalog-prices:${tx.tenantId}`;
  await sql`select pg_advisory_xact_lock(hashtextextended(${key}, 0))`.execute(tx);
}

const sizeIds = (tx: TenantTx) =>
  tx
    .selectFrom('pizzaSizes')
    .select('id')
    .where('tenantId', '=', tx.tenantId)
    .orderBy('sort')
    .orderBy('name')
    .orderBy('id');

export async function listSizeIds(tx: TenantTx): Promise<string[]> {
  return (await sizeIds(tx).execute()).map((size) => size.id);
}

export async function listActiveSizeIds(tx: TenantTx): Promise<string[]> {
  return (await sizeIds(tx).where('active', '=', true).execute()).map((size) => size.id);
}

export function insertTier(tx: TenantTx, tier: Row<'priceTiers'>): Promise<TierRow> {
  return tx
    .insertInto('priceTiers')
    .values({ ...tier, tenantId: tx.tenantId })
    .returningAll()
    .executeTakeFirstOrThrow();
}

/** A faixa com os preços, na ordem dos tamanhos. */
export async function findTier(
  tx: TenantTx,
  id: string,
): Promise<{ tier: TierRow; prices: FoundPrice[] } | undefined> {
  const tier = await tx
    .selectFrom('priceTiers')
    .selectAll()
    .where('tenantId', '=', tx.tenantId)
    .where('id', '=', id)
    .executeTakeFirst();
  if (!tier) return undefined;

  const prices = await tx
    .selectFrom('priceTierPrices as price')
    .innerJoin('pizzaSizes as size', (join) =>
      join.onRef('size.tenantId', '=', 'price.tenantId').onRef('size.id', '=', 'price.sizeId'),
    )
    .select(['price.sizeId', 'price.priceCents'])
    .where('price.tenantId', '=', tx.tenantId)
    .where('price.tierId', '=', id)
    .orderBy('size.sort')
    .orderBy('size.name')
    .orderBy('size.id')
    .execute();
  return { tier, prices };
}

/** Sem changes, só o version e o updated_at mudam (ex.: troca de preços). */
export function updateTier(
  tx: TenantTx,
  id: string,
  version: number,
  changes: TierChanges,
): Promise<TierRow | undefined> {
  return tx
    .updateTable('priceTiers')
    .set({ ...changes, version: version + 1, updatedAt: sql<Date>`now()` })
    .where('tenantId', '=', tx.tenantId)
    .where('id', '=', id)
    .where('version', '=', version)
    .returningAll()
    .executeTakeFirst();
}

export async function replaceTierPrices(
  tx: TenantTx,
  tierId: string,
  prices: readonly FoundPrice[],
): Promise<void> {
  await tx
    .deleteFrom('priceTierPrices')
    .where('tenantId', '=', tx.tenantId)
    .where('tierId', '=', tierId)
    .execute();
  if (prices.length === 0) return;
  await tx
    .insertInto('priceTierPrices')
    .values(prices.map((price) => ({ ...price, tierId, tenantId: tx.tenantId })))
    .execute();
}

export async function listTierIdsWithoutPrice(tx: TenantTx, sizeId: string): Promise<string[]> {
  const rows = await tx
    .selectFrom('priceTiers as tier')
    .select('tier.id')
    .where('tier.tenantId', '=', tx.tenantId)
    .where((eb) =>
      eb.not(
        eb.exists(
          eb
            .selectFrom('priceTierPrices as price')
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

/** Opções ativas, de qualquer grupo, ativo ou não. Na ordem do grupo e, dentro dele, da opção. */
export async function listActiveItemIdsWithoutPrice(
  tx: TenantTx,
  sizeId: string,
): Promise<string[]> {
  const rows = await tx
    .selectFrom('optionItems as item')
    .innerJoin('optionGroups as group', (join) =>
      join.onRef('group.tenantId', '=', 'item.tenantId').onRef('group.id', '=', 'item.groupId'),
    )
    .select('item.id')
    .where('item.tenantId', '=', tx.tenantId)
    .where('item.active', '=', true)
    .where((eb) =>
      eb.not(
        eb.exists(
          eb
            .selectFrom('optionItemPrices as price')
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
    .orderBy('item.name')
    .orderBy('item.id')
    .execute();
  return rows.map((row) => row.id);
}

// ── Sabores, grupos e opções ───────────────────────────────────────

export type FlavorRow = Found<'pizzaFlavors'>;
export type FlavorWithSoldOut = WithSoldOut<FlavorRow>;
export type GroupRow = Found<'optionGroups'>;
export type ItemRow = Found<'optionItems'>;

export interface FlavorChanges {
  name?: string | undefined;
  description?: string | undefined;
  category?: string | undefined;
  tierId?: string | undefined;
  color?: string | null | undefined;
  featured?: boolean | undefined;
  sort?: number | undefined;
  active?: boolean | undefined;
}

export interface GroupChanges {
  name?: string | undefined;
  minSelect?: number | undefined;
  maxSelect?: number | undefined;
  allowPerFraction?: boolean | undefined;
  sort?: number | undefined;
  active?: boolean | undefined;
}

/** A opção não muda de grupo. */
export interface ItemChanges {
  name?: string | undefined;
  sort?: number | undefined;
  active?: boolean | undefined;
}

export function insertFlavor(tx: TenantTx, flavor: Row<'pizzaFlavors'>): Promise<FlavorRow> {
  return tx
    .insertInto('pizzaFlavors')
    .values({ ...flavor, tenantId: tx.tenantId })
    .returningAll()
    .executeTakeFirstOrThrow();
}

export function findFlavor(tx: TenantTx, id: string): Promise<FlavorWithSoldOut | undefined> {
  return tx
    .selectFrom('pizzaFlavors')
    .selectAll()
    .select(soldOutNow('pizzaFlavors'))
    .where('tenantId', '=', tx.tenantId)
    .where('id', '=', id)
    .executeTakeFirst();
}

/** Trava a linha até o fim da transação. */
export function findFlavorForUpdate(tx: TenantTx, id: string): Promise<FlavorRow | undefined> {
  return tx
    .selectFrom('pizzaFlavors')
    .selectAll()
    .where('tenantId', '=', tx.tenantId)
    .where('id', '=', id)
    .forUpdate()
    .executeTakeFirst();
}

/** Grava (ou zera) a chave da foto e soma 1 no version. A linha já foi travada. */
export async function setFlavorPhotoKey(
  tx: TenantTx,
  id: string,
  photoKey: string | null,
): Promise<void> {
  await tx
    .updateTable('pizzaFlavors')
    .set({ photoKey, version: sql<number>`version + 1`, updatedAt: sql<Date>`now()` })
    .where('tenantId', '=', tx.tenantId)
    .where('id', '=', id)
    .execute();
}

export function updateFlavor(
  tx: TenantTx,
  id: string,
  version: number,
  changes: FlavorChanges,
): Promise<FlavorRow | undefined> {
  return tx
    .updateTable('pizzaFlavors')
    .set({ ...changes, version: version + 1, updatedAt: sql<Date>`now()` })
    .where('tenantId', '=', tx.tenantId)
    .where('id', '=', id)
    .where('version', '=', version)
    .returningAll()
    .executeTakeFirst();
}

export function insertGroup(tx: TenantTx, group: Row<'optionGroups'>): Promise<GroupRow> {
  return tx
    .insertInto('optionGroups')
    .values({ ...group, tenantId: tx.tenantId })
    .returningAll()
    .executeTakeFirstOrThrow();
}

export function findGroup(tx: TenantTx, id: string): Promise<GroupRow | undefined> {
  return tx
    .selectFrom('optionGroups')
    .selectAll()
    .where('tenantId', '=', tx.tenantId)
    .where('id', '=', id)
    .executeTakeFirst();
}

export function updateGroup(
  tx: TenantTx,
  id: string,
  version: number,
  changes: GroupChanges,
): Promise<GroupRow | undefined> {
  return tx
    .updateTable('optionGroups')
    .set({ ...changes, version: version + 1, updatedAt: sql<Date>`now()` })
    .where('tenantId', '=', tx.tenantId)
    .where('id', '=', id)
    .where('version', '=', version)
    .returningAll()
    .executeTakeFirst();
}

export async function countActiveItems(tx: TenantTx, groupId: string): Promise<number> {
  const { total } = await tx
    .selectFrom('optionItems')
    .select((eb) => eb.fn.countAll().as('total'))
    .where('tenantId', '=', tx.tenantId)
    .where('groupId', '=', groupId)
    .where('active', '=', true)
    .executeTakeFirstOrThrow();
  return Number(total);
}

export function insertItem(tx: TenantTx, item: Row<'optionItems'>): Promise<ItemRow> {
  return tx
    .insertInto('optionItems')
    .values({ ...item, tenantId: tx.tenantId })
    .returningAll()
    .executeTakeFirstOrThrow();
}

/** A opção com os preços, na ordem dos tamanhos. */
export async function findItem(
  tx: TenantTx,
  id: string,
): Promise<{ item: WithSoldOut<ItemRow>; prices: FoundPrice[] } | undefined> {
  const item = await tx
    .selectFrom('optionItems')
    .selectAll()
    .select(soldOutNow('optionItems'))
    .where('tenantId', '=', tx.tenantId)
    .where('id', '=', id)
    .executeTakeFirst();
  if (!item) return undefined;

  const prices = await tx
    .selectFrom('optionItemPrices as price')
    .innerJoin('pizzaSizes as size', (join) =>
      join.onRef('size.tenantId', '=', 'price.tenantId').onRef('size.id', '=', 'price.sizeId'),
    )
    .select(['price.sizeId', 'price.priceCents'])
    .where('price.tenantId', '=', tx.tenantId)
    .where('price.itemId', '=', id)
    .orderBy('size.sort')
    .orderBy('size.name')
    .orderBy('size.id')
    .execute();
  return { item, prices };
}

export function updateItem(
  tx: TenantTx,
  id: string,
  version: number,
  changes: ItemChanges,
): Promise<ItemRow | undefined> {
  return tx
    .updateTable('optionItems')
    .set({ ...changes, version: version + 1, updatedAt: sql<Date>`now()` })
    .where('tenantId', '=', tx.tenantId)
    .where('id', '=', id)
    .where('version', '=', version)
    .returningAll()
    .executeTakeFirst();
}

export async function replaceItemPrices(
  tx: TenantTx,
  itemId: string,
  prices: readonly FoundPrice[],
): Promise<void> {
  await tx
    .deleteFrom('optionItemPrices')
    .where('tenantId', '=', tx.tenantId)
    .where('itemId', '=', itemId)
    .execute();
  if (prices.length === 0) return;
  await tx
    .insertInto('optionItemPrices')
    .values(prices.map((price) => ({ ...price, itemId, tenantId: tx.tenantId })))
    .execute();
}

// ── Esgotado (spec 004, 9.3) ───────────────────────────────────────

type SoldOutTable = 'pizzaFlavors' | 'optionItems';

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

export const setFlavorSoldOut = (tx: TenantTx, id: string, soldOut: boolean, until: Date | null) =>
  writeSoldOut(tx, 'pizzaFlavors', id, soldOut, until);

export const setOptionItemSoldOut = (
  tx: TenantTx,
  id: string,
  soldOut: boolean,
  until: Date | null,
) => writeSoldOut(tx, 'optionItems', id, soldOut, until);
