// Escopo só de conta, sem tenant (spec 000, 6.2). Importável só por platform/auth/*.
import type { DB } from '@foodflow/db';
import { sql, type Transaction } from 'kysely';
import { getDb } from './kysely.js';

declare const accountBrand: unique symbol;

export type AccountTx = Transaction<DB> & {
  readonly [accountBrand]: true;
  readonly accountId: string;
};

export function withAccount<T>(accountId: string, fn: (tx: AccountTx) => Promise<T>): Promise<T> {
  return getDb()
    .transaction()
    .execute(async (trx) => {
      await sql`select set_config('app.account_id', ${accountId}, true)`.execute(trx);
      return fn(Object.assign(trx, { accountId }) as AccountTx);
    });
}
