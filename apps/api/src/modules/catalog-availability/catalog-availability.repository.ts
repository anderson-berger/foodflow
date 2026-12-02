// SQL das configurações do catálogo e o relógio do banco. Toda função recebe TenantTx.
import type { DB } from '@foodflow/db';
import { sql, type Selectable } from 'kysely';
import type { TenantTx } from '../../platform/db/with-tenant.js';

export type CatalogSettingsRow = Selectable<DB['catalogSettings']>;

/** O relógio do esgotado é o do banco, o mesmo das leituras (spec 004, 9.3). */
export async function dbNow(tx: TenantTx): Promise<Date> {
  const { rows } = await sql<{ now: Date }>`select now() as now`.execute(tx);
  return rows[0]!.now;
}

export function findCatalogSettings(tx: TenantTx): Promise<CatalogSettingsRow | undefined> {
  return tx
    .selectFrom('catalogSettings')
    .selectAll()
    .where('tenantId', '=', tx.tenantId)
    .executeTakeFirst();
}

/** Cria a linha com version 1. Devolve undefined se o tenant já tinha uma. */
export function insertCatalogSettings(
  tx: TenantTx,
  soldOutMode: string,
): Promise<CatalogSettingsRow | undefined> {
  return tx
    .insertInto('catalogSettings')
    .values({ tenantId: tx.tenantId, soldOutMode })
    .onConflict((conflict) => conflict.column('tenantId').doNothing())
    .returningAll()
    .executeTakeFirst();
}

/** Devolve undefined se não havia linha com essa versão. */
export function updateCatalogSettings(
  tx: TenantTx,
  version: number,
  soldOutMode: string,
): Promise<CatalogSettingsRow | undefined> {
  return tx
    .updateTable('catalogSettings')
    .set({ soldOutMode, version: version + 1, updatedAt: sql<Date>`now()` })
    .where('tenantId', '=', tx.tenantId)
    .where('version', '=', version)
    .returningAll()
    .executeTakeFirst();
}
