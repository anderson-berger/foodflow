// Tabela global sessions. Toda coluna de tempo comparada por regra vem do relógio injetado (6.3).
import type { DB } from '@foodflow/db';
import type { Kysely, Insertable, Selectable } from 'kysely';
import { getDb } from '../db/kysely.js';

export type Session = Selectable<DB['sessions']>;

export const sessionsRepo = {
  async create(session: Insertable<DB['sessions']>): Promise<void> {
    await getDb().insertInto('sessions').values(session).execute();
  },

  /** Não revogada e não expirada. */
  findActiveByTokenHash(tokenHash: Buffer, now: Date): Promise<Session | undefined> {
    return getDb()
      .selectFrom('sessions')
      .selectAll()
      .where('tokenHash', '=', tokenHash)
      .where('revokedAt', 'is', null)
      .where('expiresAt', '>', now)
      .executeTakeFirst();
  },

  async touch(id: string, now: Date): Promise<void> {
    await getDb().updateTable('sessions').set({ lastSeenAt: now }).where('id', '=', id).execute();
  },

  async revoke(id: string, now: Date): Promise<void> {
    await getDb().updateTable('sessions').set({ revokedAt: now }).where('id', '=', id).execute();
  },

  /** Revoga as sessões ainda abertas da conta. Recebe a transação de quem chama. */
  async revokeAllForAccount(db: Kysely<DB>, accountId: string, now: Date): Promise<void> {
    await db
      .updateTable('sessions')
      .set({ revokedAt: now })
      .where('accountId', '=', accountId)
      .where('revokedAt', 'is', null)
      .execute();
  },

  async setActiveTenant(id: string, tenantId: string): Promise<void> {
    await getDb()
      .updateTable('sessions')
      .set({ activeTenantId: tenantId })
      .where('id', '=', id)
      .execute();
  },
};
