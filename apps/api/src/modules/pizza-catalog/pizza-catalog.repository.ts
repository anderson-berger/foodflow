// SQL do catálogo de pizza. Toda função recebe TenantTx (spec 000, 6.1).
import type { DB } from '@foodflow/db';
import type { Insertable } from 'kysely';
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
