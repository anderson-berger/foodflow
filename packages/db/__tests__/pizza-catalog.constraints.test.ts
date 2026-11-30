// Constraints e RLS do catálogo de pizza (spec 001, seção 4; tarefa 001/T01).
// Roda como foodflow_app. O pacote db não enxerga o withTenant da API, então cada caso
// abre uma transação, define o tenant com set_config(..., true) e sempre faz rollback.
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const url = process.env.DATABASE_URL;
if (!url) throw new Error('Defina DATABASE_URL (no devcontainer ela já vem definida).');

const app = new pg.Client({ connectionString: url });

beforeAll(() => app.connect());
afterAll(() => app.end());

const TABLES = [
  'pizza_sizes',
  'price_tiers',
  'price_tier_prices',
  'pizza_flavors',
  'option_groups',
  'option_items',
  'option_item_prices',
  'pizza_settings',
] as const;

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

/** O tenant só vale até o fim da transação; '' volta a "sem tenant" (nullif da 5.3 da 000). */
const setTenant = (tenantId: string) =>
  app.query(`select set_config('app.tenant_id', $1, true)`, [tenantId]);

async function insertSize(tenantId: string, maxFlavors = 2): Promise<string> {
  const id = randomUUID();
  await app.query(
    `insert into pizza_sizes (id, tenant_id, name, slices, max_flavors)
     values ($1, $2, 'Média', 6, $3)`,
    [id, tenantId, maxFlavors],
  );
  return id;
}

async function insertTier(tenantId: string): Promise<string> {
  const id = randomUUID();
  await app.query(`insert into price_tiers (id, tenant_id, name) values ($1, $2, 'Tradicional')`, [
    id,
    tenantId,
  ]);
  return id;
}

async function insertFlavor(
  tenantId: string,
  tierId: string,
  fields: { category?: string; color?: string | null } = {},
): Promise<string> {
  const id = randomUUID();
  await app.query(
    `insert into pizza_flavors (id, tenant_id, name, category, tier_id, color)
     values ($1, $2, 'Calabresa', $3, $4, $5)`,
    [id, tenantId, fields.category ?? 'savory', tierId, fields.color ?? null],
  );
  return id;
}

async function insertGroup(tenantId: string, minSelect = 1, maxSelect = 1): Promise<string> {
  const id = randomUUID();
  await app.query(
    `insert into option_groups (id, tenant_id, name, min_select, max_select)
     values ($1, $2, 'Borda', $3, $4)`,
    [id, tenantId, minSelect, maxSelect],
  );
  return id;
}

/** Uma linha em cada uma das oito tabelas, no tenant atual. */
async function insertFullCatalog(tenantId: string): Promise<void> {
  const sizeId = await insertSize(tenantId);
  const tierId = await insertTier(tenantId);
  await app.query(
    `insert into price_tier_prices (tenant_id, tier_id, size_id, price_cents) values ($1, $2, $3, 4990)`,
    [tenantId, tierId, sizeId],
  );
  await insertFlavor(tenantId, tierId, { color: '#b45309' });
  const groupId = await insertGroup(tenantId);
  const itemId = randomUUID();
  await app.query(
    `insert into option_items (id, tenant_id, group_id, name) values ($1, $2, $3, 'Catupiry')`,
    [itemId, tenantId, groupId],
  );
  await app.query(
    `insert into option_item_prices (tenant_id, item_id, size_id, price_cents) values ($1, $2, $3, 800)`,
    [tenantId, itemId, sizeId],
  );
  await app.query(`insert into pizza_settings (tenant_id) values ($1)`, [tenantId]);
}

const CHECK_VIOLATION = '23514';
const FK_VIOLATION = '23503';

describe('catálogo de pizza: constraints', () => {
  it('preço de faixa do tenant A apontando para um tamanho do tenant B → erro de FK', async () => {
    await inRolledBackTransaction(async () => {
      const tenantA = await createTenant();
      const tenantB = await createTenant();
      await setTenant(tenantB);
      const sizeOfB = await insertSize(tenantB);
      await setTenant(tenantA);
      const tierOfA = await insertTier(tenantA);

      await expect(
        app.query(
          `insert into price_tier_prices (tenant_id, tier_id, size_id, price_cents)
           values ($1, $2, $3, 4990)`,
          [tenantA, tierOfA, sizeOfB],
        ),
      ).rejects.toMatchObject({ code: FK_VIOLATION, table: 'price_tier_prices' });
    });
  });

  it('max_flavors = 5 → erro de check', async () => {
    await inRolledBackTransaction(async () => {
      const tenantId = await createTenant();
      await setTenant(tenantId);
      await expect(insertSize(tenantId, 5)).rejects.toMatchObject({
        code: CHECK_VIOLATION,
        constraint: 'pizza_sizes_max_flavors_check',
      });
    });
  });

  it('min_select = 2 e max_select = 1 → erro de check', async () => {
    await inRolledBackTransaction(async () => {
      const tenantId = await createTenant();
      await setTenant(tenantId);
      await expect(insertGroup(tenantId, 2, 1)).rejects.toMatchObject({
        code: CHECK_VIOLATION,
        constraint: 'option_groups_check',
      });
    });
  });

  it("category = 'salty' → erro de check", async () => {
    await inRolledBackTransaction(async () => {
      const tenantId = await createTenant();
      await setTenant(tenantId);
      const tierId = await insertTier(tenantId);
      await expect(insertFlavor(tenantId, tierId, { category: 'salty' })).rejects.toMatchObject({
        code: CHECK_VIOLATION,
        constraint: 'pizza_flavors_category_check',
      });
    });
  });

  it.each(['red', '#ABCDEF', '#abc'])('color = %j → erro de check', async (color) => {
    await inRolledBackTransaction(async () => {
      const tenantId = await createTenant();
      await setTenant(tenantId);
      const tierId = await insertTier(tenantId);
      await expect(insertFlavor(tenantId, tierId, { color })).rejects.toMatchObject({
        code: CHECK_VIOLATION,
        constraint: 'pizza_flavors_color_check',
      });
    });
  });

  it.each([null, '#b45309'])('color = %j passa', async (color) => {
    await inRolledBackTransaction(async () => {
      const tenantId = await createTenant();
      await setTenant(tenantId);
      const tierId = await insertTier(tenantId);
      const id = await insertFlavor(tenantId, tierId, { color });
      const { rows } = await app.query('select color from pizza_flavors where id = $1', [id]);
      expect(rows).toEqual([{ color }]);
    });
  });

  it("pizza_settings com pricing_rule = 'proportional' → erro de check", async () => {
    await inRolledBackTransaction(async () => {
      const tenantId = await createTenant();
      await setTenant(tenantId);
      await expect(
        app.query(
          `insert into pizza_settings (tenant_id, pricing_rule) values ($1, 'proportional')`,
          [tenantId],
        ),
      ).rejects.toMatchObject({
        code: CHECK_VIOLATION,
        constraint: 'pizza_settings_pricing_rule_check',
      });
    });
  });
});

describe('catálogo de pizza: RLS', () => {
  it('sem tenant definido, select em cada tabela devolve 0 linhas', async () => {
    await inRolledBackTransaction(async () => {
      const tenantId = await createTenant();
      await setTenant(tenantId);
      await insertFullCatalog(tenantId);

      // Prova de que há dado: com o tenant, cada tabela tem uma linha.
      for (const table of TABLES) {
        const { rows } = await app.query(`select count(*)::int as n from ${table}`);
        expect(rows, table).toEqual([{ n: 1 }]);
      }

      await setTenant('');
      for (const table of TABLES) {
        const { rows } = await app.query(`select count(*)::int as n from ${table}`);
        expect(rows, table).toEqual([{ n: 0 }]);
      }
    });
  });
});
