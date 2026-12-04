// Constraints e RLS da aparência da loja (spec 007, seção 10; tarefa aparencia/migration).
// Roda como foodflow_app. Cada caso abre uma transação, define o tenant com
// set_config(..., true) e sempre faz rollback.
import { randomUUID } from 'node:crypto';
import { BACKGROUNDS, FONTS, PRIMARY_COLORS, RADII } from '@foodflow/contracts';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const url = process.env.DATABASE_URL;
if (!url) throw new Error('Defina DATABASE_URL (no devcontainer ela já vem definida).');

const app = new pg.Client({ connectionString: url });

beforeAll(() => app.connect());
afterAll(() => app.end());

const CHECK_VIOLATION = '23514';
const UNIQUE_VIOLATION = '23505';
const RLS_VIOLATION = '42501';

/** Executa `run` numa transação sempre revertida. */
async function inRolledBackTransaction(run: () => Promise<void>): Promise<void> {
  await app.query('begin');
  try {
    await run();
  } finally {
    await app.query('rollback');
  }
}

/** tenants é global (sem RLS): o foodflow_app insere sem tenant definido. */
async function createTenant(): Promise<string> {
  const id = randomUUID();
  const slug = `t-${id.slice(0, 8)}`;
  await app.query('insert into tenants (id, slug, name) values ($1, $2, $3)', [id, slug, slug]);
  return id;
}

/** O tenant só vale até o fim da transação; '' volta a "sem tenant". */
const setTenant = (tenantId: string) =>
  app.query(`select set_config('app.tenant_id', $1, true)`, [tenantId]);

async function insertAppearance(
  tenantId: string,
  extra: Record<string, string> = {},
): Promise<void> {
  const cols = ['tenant_id', ...Object.keys(extra)];
  const values = [tenantId, ...Object.values(extra)];
  const params = values.map((_, i) => `$${i + 1}`).join(', ');
  await app.query(`insert into tenant_appearance (${cols.join(', ')}) values (${params})`, values);
}

const key = (tenantId: string, kind: string, ext = 'webp') =>
  `t/${tenantId}/${kind}/${randomUUID()}.${ext}`;

/** Os ids entre aspas simples de um check, na ordem em que aparecem. */
function idsOf(definition: string): string[] {
  return [...definition.matchAll(/'([^']+)'::text/g)].map((m) => m[1] as string);
}

describe('aparência: constraints', () => {
  it('A1: só com o tenant_id, nasce com o tema padrão, sem chaves e version 1', async () => {
    await inRolledBackTransaction(async () => {
      const tenantId = await createTenant();
      await setTenant(tenantId);
      await insertAppearance(tenantId);
      const { rows } = await app.query(
        `select primary_color, background, font, radius, logo_key, cover_key, version
           from tenant_appearance where tenant_id = $1`,
        [tenantId],
      );
      expect(rows).toEqual([
        {
          primary_color: 'manjericao',
          background: 'farinha',
          font: 'bricolage-grotesque',
          radius: 'arredondado',
          logo_key: null,
          cover_key: null,
          version: 1,
        },
      ]);
    });
  });

  it.each([
    ['primary_color', 'azul'],
    ['font', 'arial'],
    ['radius', 'redondo'],
    ['background', '#F6F3EE'],
  ])('A2: %s com "%s" viola o check', async (column, value) => {
    await inRolledBackTransaction(async () => {
      const tenantId = await createTenant();
      await setTenant(tenantId);
      await expect(insertAppearance(tenantId, { [column]: value })).rejects.toMatchObject({
        code: CHECK_VIOLATION,
        constraint: `tenant_appearance_${column}_check`,
      });
    });
  });

  it.each([
    ['incoming/', (t: string) => `incoming/${t}/${randomUUID()}.webp`],
    ['cover/', (t: string) => key(t, 'cover')],
    ['extensão .png', (t: string) => key(t, 'logo', 'png')],
  ])('A3: logo_key com %s viola o check', async (_label, build) => {
    await inRolledBackTransaction(async () => {
      const tenantId = await createTenant();
      await setTenant(tenantId);
      await expect(insertAppearance(tenantId, { logo_key: build(tenantId) })).rejects.toMatchObject(
        { code: CHECK_VIOLATION, constraint: 'tenant_appearance_logo_key_check' },
      );
    });
  });

  it('A3: logo_key válida é gravada', async () => {
    await inRolledBackTransaction(async () => {
      const tenantId = await createTenant();
      await setTenant(tenantId);
      const logoKey = key(tenantId, 'logo');
      await insertAppearance(tenantId, { logo_key: logoKey });
      const { rows } = await app.query('select logo_key from tenant_appearance');
      expect(rows).toEqual([{ logo_key: logoKey }]);
    });
  });

  it('A4: photo_key válida grava em produto e em sabor; com logo/ viola o check', async () => {
    await inRolledBackTransaction(async () => {
      const tenantId = await createTenant();
      await setTenant(tenantId);
      const photoKey = key(tenantId, 'photo', 'jpg');

      const categoryId = randomUUID();
      await app.query(
        `insert into product_categories (id, tenant_id, name) values ($1, $2, 'Bebidas')`,
        [categoryId, tenantId],
      );
      await app.query(
        `insert into products (id, tenant_id, category_id, name, photo_key)
         values ($1, $2, $3, 'Refrigerante', $4)`,
        [randomUUID(), tenantId, categoryId, photoKey],
      );

      const tierId = randomUUID();
      await app.query(
        `insert into price_tiers (id, tenant_id, name) values ($1, $2, 'Tradicional')`,
        [tierId, tenantId],
      );
      await app.query(
        `insert into pizza_flavors (id, tenant_id, name, category, tier_id, photo_key)
         values ($1, $2, 'Calabresa', 'savory', $3, $4)`,
        [randomUUID(), tenantId, tierId, photoKey],
      );

      for (const table of ['products', 'pizza_flavors'] as const) {
        const { rows } = await app.query(`select photo_key from ${table}`);
        expect(rows, table).toEqual([{ photo_key: photoKey }]);

        await app.query('savepoint antes');
        await expect(
          app.query(`update ${table} set photo_key = $1`, [key(tenantId, 'logo')]),
        ).rejects.toMatchObject({ code: CHECK_VIOLATION, constraint: `${table}_photo_key_check` });
        await app.query('rollback to savepoint antes');
      }
    });
  });

  it('A5: os ids de cada check são os das listas de @foodflow/contracts', async () => {
    const { rows } = await app.query<{ conname: string; def: string }>(
      `select conname, pg_get_constraintdef(oid) as def
         from pg_constraint
        where conrelid = 'tenant_appearance'::regclass and contype = 'c'`,
    );
    const defs = Object.fromEntries(rows.map((r) => [r.conname, r.def]));
    const lists = {
      primary_color: PRIMARY_COLORS,
      background: BACKGROUNDS,
      font: FONTS,
      radius: RADII,
    };
    for (const [column, list] of Object.entries(lists)) {
      const def = defs[`tenant_appearance_${column}_check`];
      expect(def, column).toBeDefined();
      expect(idsOf(def as string), column).toEqual(list.map((item) => item.id));
    }
  });

  it('A7: segunda linha para o mesmo tenant viola a chave primária', async () => {
    await inRolledBackTransaction(async () => {
      const tenantId = await createTenant();
      await setTenant(tenantId);
      await insertAppearance(tenantId);
      await expect(insertAppearance(tenantId)).rejects.toMatchObject({
        code: UNIQUE_VIOLATION,
        constraint: 'tenant_appearance_pkey',
      });
    });
  });
});

describe('aparência: RLS', () => {
  it('A6: o tenant A não vê a linha do B e o with check barra a gravação', async () => {
    await inRolledBackTransaction(async () => {
      const tenantA = await createTenant();
      const tenantB = await createTenant();
      await setTenant(tenantB);
      await insertAppearance(tenantB);

      await setTenant(tenantA);
      const { rows } = await app.query('select count(*)::int as n from tenant_appearance');
      expect(rows).toEqual([{ n: 0 }]);

      const updated = await app.query(`update tenant_appearance set font = 'lora'`);
      expect(updated.rowCount).toBe(0);

      await expect(insertAppearance(tenantB)).rejects.toMatchObject({ code: RLS_VIOLATION });
    });
  });
});
