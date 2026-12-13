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

// O unaccent não está instalado (migration da unit_operation): a busca tira o acento assim.
const ACCENTED = 'áàâãäéèêëíìîïóòôõöúùûüçñ';
const PLAIN = 'aaaaaeeeeiiiiooooouuuucn';

/** Do lado do JS, a mesma regra do `translate` de `page`: sem acento e em minúsculas. */
export function searchKey(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

const escapeLike = (text: string) => text.replace(/[\\%_]/g, (ch) => `\\${ch}`);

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

  /**
   * Uma página, do mais novo para o mais antigo, e o total da busca.
   * `term` já vem sem acento e em minúsculas (`searchKey`): casa com o nome ou o slug.
   */
  async page(
    opts: { term?: string | undefined; limit: number; offset: number },
    db: Kysely<DB> = getDb(),
  ): Promise<{ rows: TenantWithHost[]; total: number }> {
    const pattern = opts.term ? `%${escapeLike(opts.term)}%` : null;
    const base = withHost(db).$if(pattern !== null, (qb) =>
      qb.where((eb) =>
        eb.or([
          eb(sql<string>`translate(lower(tenants.name), ${ACCENTED}, ${PLAIN})`, 'like', pattern),
          eb('tenants.slug', 'like', pattern),
        ]),
      ),
    );
    const [rows, count] = await Promise.all([
      base
        .orderBy('tenants.createdAt', 'desc')
        .orderBy('tenants.id', 'desc')
        .limit(opts.limit)
        .offset(opts.offset)
        .execute(),
      base
        .clearSelect()
        .select((eb) => eb.fn.countAll<string>().as('total'))
        .executeTakeFirstOrThrow(),
    ]);
    return { rows, total: Number(count.total) };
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
