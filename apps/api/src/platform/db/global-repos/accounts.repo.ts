// Tabela global, sem RLS. Dentro do callback de uma transação (spec 000, 6.1), só passando
// a própria transação como `db`.
import type { DB } from '@foodflow/db';
import { sql, type Insertable, type Selectable, type Kysely } from 'kysely';
import { getDb } from '../kysely.js';

export type Account = Selectable<DB['accounts']>;

export const accountsRepo = {
  insert(
    account: Pick<Insertable<DB['accounts']>, 'id' | 'email' | 'name' | 'passwordHash'>,
    db: Kysely<DB> = getDb(),
  ): Promise<Account> {
    return db.insertInto('accounts').values(account).returningAll().executeTakeFirstOrThrow();
  },

  findById(id: string): Promise<Account | undefined> {
    return getDb().selectFrom('accounts').selectAll().where('id', '=', id).executeTakeFirst();
  },

  /** O e-mail chega normalizado (minúsculas). */
  findByEmail(email: string): Promise<Account | undefined> {
    return getDb().selectFrom('accounts').selectAll().where('email', '=', email).executeTakeFirst();
  },

  async updatePasswordHash(
    id: string,
    passwordHash: string,
    db: Kysely<DB> = getDb(),
  ): Promise<void> {
    await db
      .updateTable('accounts')
      .set({ passwordHash, updatedAt: sql<Date>`now()` })
      .where('id', '=', id)
      .execute();
  },
};
