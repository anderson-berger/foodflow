// Tabela global account_invites (spec 010, I1 e I2). Quem chama passa a própria transação.
import type { DB } from '@foodflow/db';
import type { Kysely } from 'kysely';
import { INVITE_TTL_HOURS } from './invites.js';
import { hashToken, newToken } from './token.js';

export type InvitePurpose = 'first_access' | 'password_reset';

export const invitesRepo = {
  /** Invalida os convites abertos da conta e grava o novo. O token só volta aqui. */
  async create(
    db: Kysely<DB>,
    input: { accountId: string; purpose: InvitePurpose; createdBy: string; now: Date },
  ): Promise<{ token: string; expiresAt: Date }> {
    const { accountId, purpose, createdBy, now } = input;
    await db
      .updateTable('accountInvites')
      .set({ usedAt: now })
      .where('accountId', '=', accountId)
      .where('usedAt', 'is', null)
      .execute();
    const token = newToken();
    const expiresAt = new Date(now.getTime() + INVITE_TTL_HOURS * 3_600_000);
    await db
      .insertInto('accountInvites')
      .values({ tokenHash: hashToken(token), accountId, purpose, expiresAt, createdBy })
      .execute();
    return { token, expiresAt };
  },
};
