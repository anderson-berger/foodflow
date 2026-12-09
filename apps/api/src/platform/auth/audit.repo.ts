// Auditoria da plataforma (A5). Quem chama passa a própria transação, para a ação e o registro
// valerem juntos ou nenhum dos dois.
import type { DB } from '@foodflow/db';
import type { Kysely } from 'kysely';
import { newId } from '../ids.js';

export type PlatformAuditAction =
  | 'tenant.create'
  | 'tenant.update'
  | 'tenant.suspend'
  | 'tenant.reactivate'
  | 'invite.create'
  | 'support.enter'
  | 'support.leave';

export interface PlatformAuditEntry {
  operatorAccountId: string;
  tenantId: string | null;
  action: PlatformAuditAction;
  details: Record<string, unknown>;
}

export interface AuditRow {
  id: string;
  action: string;
  details: unknown;
  at: Date;
  operatorName: string;
}

export const auditRepo = {
  async append(db: Kysely<DB>, entry: PlatformAuditEntry): Promise<void> {
    await db
      .insertInto('platformAudit')
      .values({
        id: newId(),
        operatorAccountId: entry.operatorAccountId,
        tenantId: entry.tenantId,
        action: entry.action,
        details: JSON.stringify(entry.details),
      })
      .execute();
  },

  /** As mais recentes do restaurante, com o nome de quem agiu. */
  async listByTenant(db: Kysely<DB>, tenantId: string, limit: number): Promise<AuditRow[]> {
    return db
      .selectFrom('platformAudit')
      .innerJoin('accounts', 'accounts.id', 'platformAudit.operatorAccountId')
      .select([
        'platformAudit.id',
        'platformAudit.action',
        'platformAudit.details',
        'platformAudit.at',
        'accounts.name as operatorName',
      ])
      .where('platformAudit.tenantId', '=', tenantId)
      .orderBy('platformAudit.at', 'desc')
      .orderBy('platformAudit.id', 'desc')
      .limit(limit)
      .execute();
  },
};
