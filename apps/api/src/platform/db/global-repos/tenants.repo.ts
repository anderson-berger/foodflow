// Tabela global, sem RLS. Dentro do callback de uma transação (spec 000, 6.1), só passando
// a própria transação como `db`.
import type { DB } from '@foodflow/db';
import { sql, type Insertable, type Selectable, type Kysely } from 'kysely';
import { getDb } from '../kysely.js';

export type Tenant = Selectable<DB['tenants']>;
/** O tenant com o host do domínio `platform`. */
export type TenantWithHost = Tenant & { host: string };

export interface TenantPatch {
  name?: string | undefined;
  plan?: string | null | undefined;
  storeModel?: string | undefined;
  notes?: string | null | undefined;
}

function withHost(db: Kysely<DB>) {
  return db
    .selectFrom('tenants')
    .innerJoin('tenantDomains', (join) =>
      join
        .onRef('tenantDomains.tenantId', '=', 'tenants.id')
        .on('tenantDomains.kind', '=', 'platform'),
    )
    .selectAll('tenants')
    .select('tenantDomains.host');
}

export const tenantsRepo = {
  insert(
    tenant: Pick<
      Insertable<DB['tenants']>,
      'id' | 'slug' | 'name' | 'plan' | 'storeModel' | 'notes'
    >,
    db: Kysely<DB> = getDb(),
  ): Promise<Tenant> {
    return db.insertInto('tenants').values(tenant).returningAll().executeTakeFirstOrThrow();
  },

  findById(id: string, db: Kysely<DB> = getDb()): Promise<Tenant | undefined> {
    return db.selectFrom('tenants').selectAll().where('id', '=', id).executeTakeFirst();
  },

  findBySlug(slug: string): Promise<Tenant | undefined> {
    return getDb().selectFrom('tenants').selectAll().where('slug', '=', slug).executeTakeFirst();
  },

  /** Do mais novo para o mais antigo. */
  list(db: Kysely<DB> = getDb()): Promise<TenantWithHost[]> {
    return withHost(db)
      .orderBy('tenants.createdAt', 'desc')
      .orderBy('tenants.id', 'desc')
      .execute();
  },

  findWithHost(id: string, db: Kysely<DB> = getDb()): Promise<TenantWithHost | undefined> {
    return withHost(db).where('tenants.id', '=', id).executeTakeFirst();
  },

  async update(db: Kysely<DB>, id: string, patch: TenantPatch): Promise<void> {
    await db
      .updateTable('tenants')
      .set({ ...patch, updatedAt: sql<Date>`now()` })
      .where('id', '=', id)
      .execute();
  },

  /** False se o status não era `from`. */
  async setStatus(
    db: Kysely<DB>,
    id: string,
    from: 'active' | 'suspended',
    to: 'active' | 'suspended',
  ): Promise<boolean> {
    const rows = await db
      .updateTable('tenants')
      .set({ status: to, updatedAt: sql<Date>`now()` })
      .where('id', '=', id)
      .where('status', '=', from)
      .returning('id')
      .execute();
    return rows.length > 0;
  },
};
