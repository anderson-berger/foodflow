// Guardrails de banco (spec 000, seção 15, G1–G6). Genéricos: valem para tabelas futuras.
// As consultas usam o pg_catalog, e não o information_schema, porque este esconde
// objetos sobre os quais o papel não tem privilégio.
import { readFileSync } from 'node:fs';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Defina ${name} (no devcontainer ela já vem definida).`);
  return value;
}

const globalTables = readFileSync(new URL('../global-tables.txt', import.meta.url), 'utf8')
  .split('\n')
  .map((line) => line.replace(/#.*/, '').trim())
  .filter(Boolean);

const app = new pg.Client({ connectionString: requireEnv('DATABASE_URL') });
const owner = new pg.Client({ connectionString: requireEnv('DATABASE_URL_DIRECT') });

beforeAll(async () => {
  await app.connect();
  await owner.connect();
});

afterAll(async () => {
  await app.end();
  await owner.end();
});

async function names(client: pg.Client, sql: string, params: unknown[] = []): Promise<string[]> {
  const result = await client.query<{ name: string }>(sql, params);
  return result.rows.map((row) => row.name);
}

const TABLES = `
  select c.oid, c.relname, c.relrowsecurity, c.relforcerowsecurity
  from pg_class c
  where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p')
`;

const HAS_TENANT_ID = `
  exists (
    select 1 from pg_attribute a
    where a.attrelid = t.oid and a.attname = 'tenant_id' and not a.attisdropped
  )
`;

/** G1: tabela de tenant sem RLS habilitado, sem RLS forçado ou sem policy. */
const g1Violations = (client: pg.Client) =>
  names(
    client,
    `select t.relname as name from (${TABLES}) t
     where t.relname <> all($1::text[])
       and ${HAS_TENANT_ID}
       and not (
         t.relrowsecurity and t.relforcerowsecurity
         and exists (select 1 from pg_policy p where p.polrelid = t.oid)
       )
     order by 1`,
    [globalTables],
  );

/** G2: FK entre tabelas de tenant que não liga tenant_id a tenant_id. */
const g2Violations = (client: pg.Client) =>
  names(
    client,
    `select src.relname || '.' || fk.conname as name
     from pg_constraint fk
     join (${TABLES}) src on src.oid = fk.conrelid
     join (${TABLES}) dst on dst.oid = fk.confrelid
     where fk.contype = 'f'
       and src.relname <> all($1::text[])
       and dst.relname <> all($1::text[])
       and not exists (
         select 1
         from unnest(fk.conkey, fk.confkey) as k(src_col, dst_col)
         join pg_attribute sa on sa.attrelid = fk.conrelid and sa.attnum = k.src_col
         join pg_attribute da on da.attrelid = fk.confrelid and da.attnum = k.dst_col
         where sa.attname = 'tenant_id' and da.attname = 'tenant_id'
       )
     order by 1`,
    [globalTables],
  );

/** G3: tabela fora de global-tables.txt sem coluna tenant_id. */
const g3Violations = (client: pg.Client) =>
  names(
    client,
    `select t.relname as name from (${TABLES}) t
     where t.relname <> all($1::text[]) and not ${HAS_TENANT_ID}
     order by 1`,
    [globalTables],
  );

/** Executa DDL como foodflow_owner numa transação que é sempre revertida. */
async function inRolledBackTransaction(ddl: string, check: () => Promise<void>): Promise<void> {
  await owner.query('begin');
  try {
    await owner.query(ddl);
    await check();
  } finally {
    await owner.query('rollback');
  }
}

describe('guardrails de banco', () => {
  it('o schema tem as tabelas de tenant esperadas (G1–G3 não passam por banco vazio)', async () => {
    const tables = await names(app, `select t.relname as name from (${TABLES}) t`);
    expect(tables).toEqual(
      expect.arrayContaining(['units', 'tenant_memberships', 'membership_units']),
    );
  });

  it('G1: tabelas de tenant têm RLS habilitado, forçado e com policy', async () => {
    expect(await g1Violations(app)).toEqual([]);
  });

  it('G2: FKs entre tabelas de tenant incluem tenant_id', async () => {
    expect(await g2Violations(app)).toEqual([]);
  });

  it('G3: toda tabela fora de global-tables.txt tem tenant_id', async () => {
    expect(await g3Violations(app)).toEqual([]);
  });

  it.each(['foodflow_app', 'foodflow_owner'])(
    'G4: %s não é membro de papel com superuser ou bypassrls',
    async (role) => {
      const self = await app.query(
        'select rolsuper, rolbypassrls from pg_roles where rolname = $1',
        [role],
      );
      expect(self.rows).toEqual([{ rolsuper: false, rolbypassrls: false }]);
      expect(
        await names(
          app,
          `select r.rolname as name from pg_roles r
           where (r.rolsuper or r.rolbypassrls) and pg_has_role($1::name, r.oid, 'member')`,
          [role],
        ),
      ).toEqual([]);
    },
  );

  it('G4: foodflow_app não é dono de nenhuma relação', async () => {
    expect(
      await names(
        app,
        `select c.relname as name from pg_class c
         join pg_roles r on r.oid = c.relowner
         where r.rolname = 'foodflow_app'`,
      ),
    ).toEqual([]);
  });

  it('G5: foodflow_app não acessa schema_migrations nem cria no schema public', async () => {
    const result = await app.query(`
      select
        has_table_privilege('foodflow_app', 'public.schema_migrations',
          'select, insert, update, delete, truncate, references, trigger, maintain') as on_table,
        has_any_column_privilege('foodflow_app', 'public.schema_migrations',
          'select, insert, update, references') as on_column,
        has_schema_privilege('foodflow_app', 'public', 'create') as schema_create
    `);
    expect(result.rows).toEqual([{ on_table: false, on_column: false, schema_create: false }]);
  });

  it('G6: tabela nova do foodflow_owner já nasce com DML para o foodflow_app', async () => {
    await inRolledBackTransaction('create table g6_probe (id uuid primary key)', async () => {
      const grants = await names(
        owner,
        `select privilege_type as name from information_schema.role_table_grants
         where table_schema = 'public' and table_name = 'g6_probe' and grantee = 'foodflow_app'
         order by 1`,
      );
      expect(grants).toEqual(['DELETE', 'INSERT', 'SELECT', 'UPDATE']);
    });
  });
});

describe('os guardrails reprovam tabela mal feita', () => {
  const probe = `
    create table g_probe (id uuid primary key, tenant_id uuid not null);
    alter table g_probe enable row level security;
    create policy tenant_isolation on g_probe using (tenant_id = app_current_tenant());
  `;

  it('G1 acusa tabela sem force row level security', async () => {
    await inRolledBackTransaction(probe, async () => {
      expect(await g1Violations(owner)).toEqual(['g_probe']);
    });
  });

  it('G1 acusa tabela com RLS forçado e sem policy', async () => {
    await inRolledBackTransaction(
      `${probe}
       alter table g_probe force row level security;
       drop policy tenant_isolation on g_probe;`,
      async () => {
        expect(await g1Violations(owner)).toEqual(['g_probe']);
      },
    );
  });

  it('G2 acusa FK sem tenant_id', async () => {
    await inRolledBackTransaction(
      `${probe}
       alter table g_probe add column unit_id uuid
         constraint g_probe_unit_fk references units (id);`,
      async () => {
        expect(await g2Violations(owner)).toEqual(['g_probe.g_probe_unit_fk']);
      },
    );
  });

  it('G3 acusa tabela sem tenant_id', async () => {
    await inRolledBackTransaction('create table g_probe (id uuid primary key)', async () => {
      expect(await g3Violations(owner)).toEqual(['g_probe']);
    });
  });
});
