// Tabela global, sem RLS. Nunca chame de dentro do callback de uma transação (spec 000, 6.1).
import type { DB } from '@foodflow/db';
import { sql, type Insertable, type Selectable } from 'kysely';
import { getDb } from '../kysely.js';

export type Account = Selectable<DB['accounts']>;

export const accountsRepo = {
  insert(
    account: Pick<Insertable<DB['accounts']>, 'id' | 'email' | 'name' | 'passwordHash'>,
  ): Promise<Account> {
    return getDb().insertInto('accounts').values(account).returningAll().executeTakeFirstOrThrow();
  },

  findById(id: string): Promise<Account | undefined> {
    return getDb().selectFrom('accounts').selectAll().where('id', '=', id).executeTakeFirst();
  },

  /** O e-mail chega normalizado (minúsculas). */
  findByEmail(email: string): Promise<Account | undefined> {
    return getDb().selectFrom('accounts').selectAll().where('email', '=', email).executeTakeFirst();
  },

  async updatePasswordHash(id: string, passwordHash: string): Promise<void> {
    await getDb()
      .updateTable('accounts')
      .set({ passwordHash, updatedAt: sql<Date>`now()` })
      .where('id', '=', id)
      .execute();
  },
};
