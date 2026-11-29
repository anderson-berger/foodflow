// Tabela global, sem RLS. Dentro do callback de uma transação (spec 000, 6.1), só passando
// a própria transação como `db`.
import type { DB } from '@foodflow/db';
import type { Insertable, Selectable, Kysely } from 'kysely';
import { getDb } from '../kysely.js';

export type Tenant = Selectable<DB['tenants']>;

export const tenantsRepo = {
  insert(
    tenant: Pick<Insertable<DB['tenants']>, 'id' | 'slug' | 'name'>,
    db: Kysely<DB> = getDb(),
  ): Promise<Tenant> {
    return db.insertInto('tenants').values(tenant).returningAll().executeTakeFirstOrThrow();
  },

  findById(id: string): Promise<Tenant | undefined> {
    return getDb().selectFrom('tenants').selectAll().where('id', '=', id).executeTakeFirst();
  },

  findBySlug(slug: string): Promise<Tenant | undefined> {
    return getDb().selectFrom('tenants').selectAll().where('slug', '=', slug).executeTakeFirst();
  },
};
