// SQL do funcionamento da unidade. Toda função filtra por tenant_id, além do RLS.
import type { GeoPolygon } from '@foodflow/contracts';
import type { DB } from '@foodflow/db';
import { sql, type Selectable } from 'kysely';
import type { TenantTx } from '../../platform/db/with-tenant.js';

export type ShiftRow = Selectable<DB['unitShifts']>;
export type SettingsRow = Selectable<DB['unitSettings']>;
export type NeighborhoodRow = Selectable<DB['unitNeighborhoods']>;

export async function lockUnitOperationRow(tx: TenantTx, unitId: string): Promise<void> {
  const key = `unit-operation:${unitId}`;
  await sql`select pg_advisory_xact_lock(hashtextextended(${key}, 0))`.execute(tx);
}

export async function unitExists(tx: TenantTx, unitId: string): Promise<boolean> {
  const row = await tx
    .selectFrom('units')
    .select('id')
    .where('tenantId', '=', tx.tenantId)
    .where('id', '=', unitId)
    .executeTakeFirst();
  return row !== undefined;
}

// ── Turnos ─────────────────────────────────────────────────────────

export function listShifts(tx: TenantTx, unitId: string): Promise<ShiftRow[]> {
  return tx
    .selectFrom('unitShifts')
    .selectAll()
    .where('tenantId', '=', tx.tenantId)
    .where('unitId', '=', unitId)
    .orderBy('weekday')
    .orderBy('opensAt')
    .orderBy('id')
    .execute();
}

export async function replaceShifts(
  tx: TenantTx,
  unitId: string,
  shifts: { id: string; weekday: number; opensAt: number; closesAt: number }[],
): Promise<void> {
  await tx
    .deleteFrom('unitShifts')
    .where('tenantId', '=', tx.tenantId)
    .where('unitId', '=', unitId)
    .execute();
  if (shifts.length === 0) return;
  await tx
    .insertInto('unitShifts')
    .values(shifts.map((shift) => ({ ...shift, tenantId: tx.tenantId, unitId })))
    .execute();
}

// ── Configurações ──────────────────────────────────────────────────

export type SettingsValues = Omit<
  Selectable<DB['unitSettings']>,
  'tenantId' | 'unitId' | 'version' | 'createdAt' | 'updatedAt'
>;

export function findSettings(tx: TenantTx, unitId: string): Promise<SettingsRow | undefined> {
  return tx
    .selectFrom('unitSettings')
    .selectAll()
    .where('tenantId', '=', tx.tenantId)
    .where('unitId', '=', unitId)
    .executeTakeFirst();
}

export function insertSettings(
  tx: TenantTx,
  unitId: string,
  values: SettingsValues,
): Promise<SettingsRow | undefined> {
  return tx
    .insertInto('unitSettings')
    .values({ ...values, tenantId: tx.tenantId, unitId })
    .onConflict((conflict) => conflict.columns(['tenantId', 'unitId']).doNothing())
    .returningAll()
    .executeTakeFirst();
}

/** Devolve undefined se não havia linha com essa versão. */
export function updateSettings(
  tx: TenantTx,
  unitId: string,
  version: number,
  values: SettingsValues,
): Promise<SettingsRow | undefined> {
  return tx
    .updateTable('unitSettings')
    .set({ ...values, version: version + 1, updatedAt: sql<Date>`now()` })
    .where('tenantId', '=', tx.tenantId)
    .where('unitId', '=', unitId)
    .where('version', '=', version)
    .returningAll()
    .executeTakeFirst();
}

// ── Bairros ────────────────────────────────────────────────────────

export function listNeighborhoods(tx: TenantTx, unitId: string): Promise<NeighborhoodRow[]> {
  return tx
    .selectFrom('unitNeighborhoods')
    .selectAll()
    .where('tenantId', '=', tx.tenantId)
    .where('unitId', '=', unitId)
    .orderBy('sort')
    .orderBy('name')
    .orderBy('id')
    .execute();
}

/** Os bairros ativos com contorno desenhado, para achar o bairro pelo ponto (spec 030). */
export function listActiveAreas(
  tx: TenantTx,
  unitId: string,
): Promise<{ id: string; area: unknown }[]> {
  return tx
    .selectFrom('unitNeighborhoods')
    .select(['id', 'area'])
    .where('tenantId', '=', tx.tenantId)
    .where('unitId', '=', unitId)
    .where('active', '=', true)
    .where('area', 'is not', null)
    .orderBy('sort')
    .orderBy('id')
    .execute();
}

export function findNeighborhood(
  tx: TenantTx,
  unitId: string,
  id: string,
): Promise<NeighborhoodRow | undefined> {
  return tx
    .selectFrom('unitNeighborhoods')
    .selectAll()
    .where('tenantId', '=', tx.tenantId)
    .where('unitId', '=', unitId)
    .where('id', '=', id)
    .executeTakeFirst();
}

export function insertNeighborhood(
  tx: TenantTx,
  row: {
    id: string;
    unitId: string;
    name: string;
    feeCents: number;
    sort: number;
    // Sem cidade (o seed): vale na cidade da loja.
    kind?: 'neighborhood' | 'city' | undefined;
    cityIbgeCode?: string | undefined;
    cityName?: string | undefined;
    state?: string | undefined;
    area?: GeoPolygon | undefined;
    areaSource?: 'ibge' | undefined;
    ibgeCode?: string | undefined;
  },
): Promise<NeighborhoodRow> {
  return tx
    .insertInto('unitNeighborhoods')
    .values({
      ...row,
      area: row.area === undefined ? undefined : JSON.stringify(row.area),
      tenantId: tx.tenantId,
    })
    .returningAll()
    .executeTakeFirstOrThrow();
}

export interface NeighborhoodChanges {
  name?: string | undefined;
  feeCents?: number | undefined;
  active?: boolean | undefined;
  area?: GeoPolygon | null | undefined;
  areaSource?: 'drawn' | 'ibge' | null | undefined;
  ibgeCode?: string | null | undefined;
}

/** Devolve undefined se nenhuma linha tinha esse id e essa versão. */
export function updateNeighborhood(
  tx: TenantTx,
  unitId: string,
  id: string,
  version: number,
  changes: NeighborhoodChanges,
): Promise<NeighborhoodRow | undefined> {
  return tx
    .updateTable('unitNeighborhoods')
    .set({ ...changes, version: version + 1, updatedAt: sql<Date>`now()` })
    .where('tenantId', '=', tx.tenantId)
    .where('unitId', '=', unitId)
    .where('id', '=', id)
    .where('version', '=', version)
    .returningAll()
    .executeTakeFirst();
}

/** sort = posição, um UPDATE por id. Não mexe no version; o updated_at muda. */
export async function writeNeighborhoodOrder(
  tx: TenantTx,
  unitId: string,
  ids: string[],
): Promise<void> {
  for (const [position, id] of ids.entries()) {
    await tx
      .updateTable('unitNeighborhoods')
      .set({ sort: position, updatedAt: sql<Date>`now()` })
      .where('tenantId', '=', tx.tenantId)
      .where('unitId', '=', unitId)
      .where('id', '=', id)
      .execute();
  }
}
