// Tabela global, sem RLS. Dentro do callback de uma transação (spec 000, 6.1), só passando
// a própria transação como `db`.
import type { DB } from '@foodflow/db';
import type { Kysely, Selectable } from 'kysely';
import { getDb } from '../kysely.js';

export type TenantDomain = Selectable<DB['tenantDomains']>;

export const tenantDomainsRepo = {
  insert(
    domain: {
      host: string;
      tenantId: string;
      kind: 'platform' | 'custom';
    },
    db: Kysely<DB> = getDb(),
  ): Promise<TenantDomain> {
    return db.insertInto('tenantDomains').values(domain).returningAll().executeTakeFirstOrThrow();
  },

  /** O host chega em minúsculas e sem porta. */
  findByHost(host: string): Promise<TenantDomain | undefined> {
    return getDb()
      .selectFrom('tenantDomains')
      .selectAll()
      .where('host', '=', host)
      .executeTakeFirst();
  },
};
