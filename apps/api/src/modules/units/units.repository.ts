// SQL de units. Toda função recebe TenantTx e filtra por tenant_id, além do RLS (spec 000, 6.1).
import type { DB } from '@foodflow/db';
import { sql, type Selectable } from 'kysely';
import type { TenantTx } from '../../platform/db/with-tenant.js';
import type { AuthContext } from '../../platform/http/context.js';
import type { AddressColumns } from './units.address.js';

export type UnitRow = Selectable<DB['units']>;

/** Campos cadastrais; um campo ausente ou undefined não muda. */
export interface UnitChanges extends Partial<AddressColumns> {
  name?: string | undefined;
  phone?: string | null | undefined;
}

export interface UnitInsert extends AddressColumns {
  id: string;
  name: string;
  phone: string | null;
}

const byId = (tx: TenantTx, id: string) =>
  tx.selectFrom('units').selectAll().where('tenantId', '=', tx.tenantId).where('id', '=', id);

export const unitsRepo = {
  list(tx: TenantTx, unitScope: AuthContext['unitScope']): Promise<UnitRow[]> {
    let query = tx.selectFrom('units').selectAll().where('tenantId', '=', tx.tenantId);
    if (unitScope !== 'all') {
      // any() aceita a lista vazia; um "in ()" seria erro de sintaxe.
      query = query.where(sql<boolean>`id = any(${[...unitScope]}::uuid[])`);
    }
    return query.orderBy('name').orderBy('id').execute();
  },

  /** Todas as unidades do tenant, para leituras sem escopo de membro (ex.: a loja). */
  listAll(tx: TenantTx): Promise<UnitRow[]> {
    return unitsRepo.list(tx, 'all');
  },

  findById(tx: TenantTx, id: string): Promise<UnitRow | undefined> {
    return byId(tx, id).executeTakeFirst();
  },

  /** Trava a linha até o fim da transação. */
  findForUpdate(tx: TenantTx, id: string): Promise<UnitRow | undefined> {
    return byId(tx, id).forUpdate().executeTakeFirst();
  },

  insert(tx: TenantTx, unit: UnitInsert): Promise<UnitRow> {
    return tx
      .insertInto('units')
      .values({ ...unit, tenantId: tx.tenantId })
      .returningAll()
      .executeTakeFirstOrThrow();
  },

  /** Devolve undefined se nenhuma linha tinha esse id e essa versão. */
  update(
    tx: TenantTx,
    id: string,
    version: number,
    changes: UnitChanges,
  ): Promise<UnitRow | undefined> {
    return tx
      .updateTable('units')
      .set({ ...changes, version: version + 1, updatedAt: sql<Date>`now()` })
      .where('tenantId', '=', tx.tenantId)
      .where('id', '=', id)
      .where('version', '=', version)
      .returningAll()
      .executeTakeFirst();
  },

  /** O relógio do estado é o do banco, o mesmo do esgotado (spec 005, D3). */
  async dbNow(tx: TenantTx): Promise<Date> {
    const { rows } = await sql<{ now: Date }>`select now() as now`.execute(tx);
    return rows[0]!.now;
  },

  /** Muda só paused_until e updated_at: pausar e retomar não mexem no version (10.3). */
  setPausedUntil(tx: TenantTx, id: string, pausedUntil: Date | null): Promise<UnitRow> {
    return tx
      .updateTable('units')
      .set({ pausedUntil, updatedAt: sql<Date>`now()` })
      .where('tenantId', '=', tx.tenantId)
      .where('id', '=', id)
      .returningAll()
      .executeTakeFirstOrThrow();
  },
};
