// Tabela global account_invites (spec 010, I1 e I2). Quem chama passa a própria transação.
import type { DB } from '@foodflow/db';
import type { Kysely } from 'kysely';
import { INVITE_TTL_HOURS } from './invites.js';
import { newToken, hashToken } from './token.js';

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

  /** Convite não usado e não vencido, com o nome da conta. `for update` segura a linha. */
  async findOpenForUpdate(
    db: Kysely<DB>,
    tokenHash: Buffer,
    now: Date,
  ): Promise<{ accountId: string; purpose: InvitePurpose; name: string } | undefined> {
    const row = await db
      .selectFrom('accountInvites')
      .innerJoin('accounts', 'accounts.id', 'accountInvites.accountId')
      .select(['accountInvites.accountId', 'accountInvites.purpose', 'accounts.name'])
      .where('accountInvites.tokenHash', '=', tokenHash)
      .where('accountInvites.usedAt', 'is', null)
      .where('accountInvites.expiresAt', '>', now)
      .forUpdate()
      .executeTakeFirst();
    return row && { ...row, purpose: row.purpose as InvitePurpose };
  },

  async markUsed(db: Kysely<DB>, tokenHash: Buffer, now: Date): Promise<void> {
    await db
      .updateTable('accountInvites')
      .set({ usedAt: now })
      .where('tokenHash', '=', tokenHash)
      .execute();
  },
};
