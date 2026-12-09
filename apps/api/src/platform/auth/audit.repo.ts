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
};
