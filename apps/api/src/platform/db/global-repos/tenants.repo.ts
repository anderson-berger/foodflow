// Tabela global, sem RLS. Nunca chame de dentro do callback de uma transação (spec 000, 6.1).
import type { DB } from '@foodflow/db';
import type { Insertable, Selectable } from 'kysely';
import { getDb } from '../kysely.js';

export type Tenant = Selectable<DB['tenants']>;

export const tenantsRepo = {
  insert(tenant: Pick<Insertable<DB['tenants']>, 'id' | 'slug' | 'name'>): Promise<Tenant> {
    return getDb().insertInto('tenants').values(tenant).returningAll().executeTakeFirstOrThrow();
  },

  findById(id: string): Promise<Tenant | undefined> {
    return getDb().selectFrom('tenants').selectAll().where('id', '=', id).executeTakeFirst();
  },

  findBySlug(slug: string): Promise<Tenant | undefined> {
    return getDb().selectFrom('tenants').selectAll().where('slug', '=', slug).executeTakeFirst();
  },
};
