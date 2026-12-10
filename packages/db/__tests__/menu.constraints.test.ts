// Constraints e RLS do cardápio unificado (spec 013, seção 5; tarefa cardapio/migration).
// Roda como foodflow_app. Cada caso abre uma transação, define o tenant com
// set_config(..., true) e sempre faz rollback.
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const url = process.env.DATABASE_URL;
if (!url) throw new Error('Defina DATABASE_URL (no devcontainer ela já vem definida).');

const app = new pg.Client({ connectionString: url });

beforeAll(() => app.connect());
afterAll(() => app.end());

const TABLES = [
  'menu_size_grids',
  'menu_sizes',
  'menu_tiers',
  'menu_tier_prices',
  'menu_categories',
  'menu_products',
  'menu_product_prices',
  'menu_variants',
  'menu_ingredients',
  'menu_product_ingredients',
  'menu_option_groups',
  'menu_option_items',
  'menu_option_item_prices',
  'menu_option_group_links',
] as const;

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

const setTenant = (tenantId: string) =>
  app.query(`select set_config('app.tenant_id', $1, true)`, [tenantId]);

type Ids = Record<
  | 'grid'
  | 'size'
  | 'tier'
  | 'category'
  | 'product'
  | 'variant'
  | 'ingredient'
  | 'group'
  | 'item'
  | 'link',
  string
>;

const newIds = (): Ids => ({
  grid: randomUUID(),
  size: randomUUID(),
  tier: randomUUID(),
  category: randomUUID(),
  product: randomUUID(),
  variant: randomUUID(),
  ingredient: randomUUID(),
  group: randomUUID(),
  item: randomUUID(),
  link: randomUUID(),
});

type Insert = { table: (typeof TABLES)[number]; sql: string; params: unknown[] };

/** Uma linha em cada uma das 14 tabelas, na ordem das FKs. */
function fullInserts(t: string, i: Ids): Insert[] {
  return [
    {
      table: 'menu_size_grids',
      sql: `insert into menu_size_grids (id, tenant_id, name) values ($1, $2, 'Pizza')`,
      params: [i.grid, t],
    },
    {
      table: 'menu_sizes',
      sql: `insert into menu_sizes (id, tenant_id, grid_id, name) values ($1, $2, $3, 'Grande')`,
      params: [i.size, t, i.grid],
    },
    {
      table: 'menu_tiers',
      sql: `insert into menu_tiers (id, tenant_id, grid_id, name) values ($1, $2, $3, 'Tradicional')`,
      params: [i.tier, t, i.grid],
    },
    {
      table: 'menu_tier_prices',
      sql: `insert into menu_tier_prices (tenant_id, grid_id, tier_id, size_id, price_cents) values ($1, $2, $3, $4, 5000)`,
      params: [t, i.grid, i.tier, i.size],
    },
    {
      table: 'menu_categories',
      sql: `insert into menu_categories (id, tenant_id, name, grid_id) values ($1, $2, 'Pizzas', $3)`,
      params: [i.category, t, i.grid],
    },
    {
      table: 'menu_products',
      sql: `insert into menu_products (id, tenant_id, category_id, name, tier_id) values ($1, $2, $3, 'Calabresa', $4)`,
      params: [i.product, t, i.category, i.tier],
    },
    {
      table: 'menu_product_prices',
      sql: `insert into menu_product_prices (tenant_id, product_id, size_id, price_cents) values ($1, $2, $3, 5500)`,
      params: [t, i.product, i.size],
    },
    {
      table: 'menu_variants',
      sql: `insert into menu_variants (id, tenant_id, product_id, name, price_cents) values ($1, $2, $3, '350 ml', 600)`,
      params: [i.variant, t, i.product],
    },
    {
      table: 'menu_ingredients',
      sql: `insert into menu_ingredients (id, tenant_id, name) values ($1, $2, 'Calabresa')`,
      params: [i.ingredient, t],
    },
    {
      table: 'menu_product_ingredients',
      sql: `insert into menu_product_ingredients (tenant_id, product_id, ingredient_id) values ($1, $2, $3)`,
      params: [t, i.product, i.ingredient],
    },
    {
      table: 'menu_option_groups',
      sql: `insert into menu_option_groups (id, tenant_id, name, min_select, max_select, grid_id) values ($1, $2, 'Borda', 0, 1, $3)`,
      params: [i.group, t, i.grid],
    },
    {
      table: 'menu_option_items',
      sql: `insert into menu_option_items (id, tenant_id, group_id, name) values ($1, $2, $3, 'Catupiry')`,
      params: [i.item, t, i.group],
    },
    {
      table: 'menu_option_item_prices',
      sql: `insert into menu_option_item_prices (tenant_id, item_id, size_id, price_cents) values ($1, $2, $3, 800)`,
      params: [t, i.item, i.size],
    },
    {
      table: 'menu_option_group_links',
      sql: `insert into menu_option_group_links (id, tenant_id, group_id, category_id) values ($1, $2, $3, $4)`,
      params: [i.link, t, i.group, i.category],
    },
  ];
}

async function insertAll(t: string, i: Ids): Promise<void> {
  for (const { sql, params } of fullInserts(t, i)) await app.query(sql, params);
}

/** Um tenant com a cadeia completa; devolve os ids. */
async function seedTenant(): Promise<{ tenantId: string; ids: Ids }> {
  const tenantId = await createTenant();
  await setTenant(tenantId);
  const ids = newIds();
  await insertAll(tenantId, ids);
  return { tenantId, ids };
}

async function count(table: string): Promise<number> {
  const result = await app.query<{ n: number }>(`select count(*)::int as n from ${table}`);
  return result.rows[0]?.n ?? -1;
}

describe('RLS do cardápio unificado', () => {
  it('a linha do tenant A não aparece com o tenant B definido, em cada uma das 14 tabelas', () =>
    inRolledBackTransaction(async () => {
      const a = await seedTenant();
      const b = await createTenant();
      await setTenant(a.tenantId);
      for (const table of TABLES) {
        const own = await count(table);
        expect(own, table).toBe(1);
      }
      await setTenant(b);
      for (const table of TABLES) {
        const other = await count(table);
        expect(other, table).toBe(0);
      }
    }));

  it('o insert com o tenant_id de outro tenant é recusado, em cada uma das 14 tabelas', () =>
    inRolledBackTransaction(async () => {
      const a = await seedTenant();
      const b = await createTenant();
      await setTenant(b);
      for (const { table, sql, params } of fullInserts(a.tenantId, newIds())) {
        await app.query('savepoint s');
        await expect(app.query(sql, params), table).rejects.toThrow(/row-level security/);
        await app.query('rollback to savepoint s');
      }
    }));
});

describe('grade', () => {
  it('um preço de faixa com um tamanho de outra grade é recusado pela FK composta', () =>
    inRolledBackTransaction(async () => {
      const { tenantId, ids } = await seedTenant();
      const otherGrid = randomUUID();
      const otherSize = randomUUID();
      await app.query(
        `insert into menu_size_grids (id, tenant_id, name) values ($1, $2, 'Marmita')`,
        [otherGrid, tenantId],
      );
      await app.query(
        `insert into menu_sizes (id, tenant_id, grid_id, name) values ($1, $2, $3, 'P')`,
        [otherSize, tenantId, otherGrid],
      );
      await expect(
        app.query(
          `insert into menu_tier_prices (tenant_id, grid_id, tier_id, size_id, price_cents) values ($1, $2, $3, $4, 100)`,
          [tenantId, ids.grid, ids.tier, otherSize],
        ),
      ).rejects.toThrow(/foreign key/);
    }));
});

describe('checks', () => {
  const sizeWith = (tenantId: string, gridId: string, maxParts: number) =>
    app.query(
      `insert into menu_sizes (id, tenant_id, grid_id, name, max_parts) values ($1, $2, $3, 'X', $4)`,
      [randomUUID(), tenantId, gridId, maxParts],
    );

  it('max_parts 0 e 5 são recusados; 1 e 4 passam', () =>
    inRolledBackTransaction(async () => {
      const { tenantId, ids } = await seedTenant();
      for (const bad of [0, 5]) {
        await app.query('savepoint s');
        await expect(sizeWith(tenantId, ids.grid, bad)).rejects.toThrow(/check/);
        await app.query('rollback to savepoint s');
      }
      await sizeWith(tenantId, ids.grid, 1);
      await sizeWith(tenantId, ids.grid, 4);
    }));

  it('allow_per_part sem grade é recusado', () =>
    inRolledBackTransaction(async () => {
      const { tenantId } = await seedTenant();
      await expect(
        app.query(
          `insert into menu_option_groups (id, tenant_id, name, min_select, max_select, allow_per_part)
           values ($1, $2, 'Extra', 0, 1, true)`,
          [randomUUID(), tenantId],
        ),
      ).rejects.toThrow(/check/);
    }));

  it('opção sem nome e sem variação, e opção com os dois, são recusadas', () =>
    inRolledBackTransaction(async () => {
      const { tenantId, ids } = await seedTenant();
      await app.query('savepoint s');
      await expect(
        app.query(
          `insert into menu_option_items (id, tenant_id, group_id, price_cents) values ($1, $2, $3, 0)`,
          [randomUUID(), tenantId, ids.group],
        ),
      ).rejects.toThrow(/check/);
      await app.query('rollback to savepoint s');
      await expect(
        app.query(
          `insert into menu_option_items (id, tenant_id, group_id, name, variant_id, price_cents)
           values ($1, $2, $3, 'Coca', $4, 0)`,
          [randomUUID(), tenantId, ids.group, ids.variant],
        ),
      ).rejects.toThrow(/check/);
    }));

  it('opção de combo sem price_cents é recusada; com price_cents passa', () =>
    inRolledBackTransaction(async () => {
      const { tenantId, ids } = await seedTenant();
      await app.query('savepoint s');
      await expect(
        app.query(
          `insert into menu_option_items (id, tenant_id, group_id, variant_id) values ($1, $2, $3, $4)`,
          [randomUUID(), tenantId, ids.group, ids.variant],
        ),
      ).rejects.toThrow(/check/);
      await app.query('rollback to savepoint s');
      await app.query(
        `insert into menu_option_items (id, tenant_id, group_id, variant_id, price_cents) values ($1, $2, $3, $4, 0)`,
        [randomUUID(), tenantId, ids.group, ids.variant],
      );
    }));

  it('ligação sem alvo, e com os dois alvos, é recusada', () =>
    inRolledBackTransaction(async () => {
      const { tenantId, ids } = await seedTenant();
      await app.query('savepoint s');
      await expect(
        app.query(
          `insert into menu_option_group_links (id, tenant_id, group_id) values ($1, $2, $3)`,
          [randomUUID(), tenantId, ids.group],
        ),
      ).rejects.toThrow(/check/);
      await app.query('rollback to savepoint s');
      await expect(
        app.query(
          `insert into menu_option_group_links (id, tenant_id, group_id, category_id, product_id) values ($1, $2, $3, $4, $5)`,
          [randomUUID(), tenantId, ids.group, ids.category, ids.product],
        ),
      ).rejects.toThrow(/check/);
    }));

  it('sold_out_until sem sold_out é recusado, no produto, na variação e na opção', () =>
    inRolledBackTransaction(async () => {
      const { tenantId, ids } = await seedTenant();
      const until = '2030-01-01T00:00:00Z';
      const cases: [string, unknown[]][] = [
        [
          `insert into menu_products (id, tenant_id, category_id, name, sold_out_until) values ($1, $2, $3, 'X', $4)`,
          [randomUUID(), tenantId, ids.category, until],
        ],
        [
          `insert into menu_variants (id, tenant_id, product_id, name, price_cents, sold_out_until) values ($1, $2, $3, 'X', 1, $4)`,
          [randomUUID(), tenantId, ids.product, until],
        ],
        [
          `insert into menu_option_items (id, tenant_id, group_id, name, sold_out_until) values ($1, $2, $3, 'X', $4)`,
          [randomUUID(), tenantId, ids.group, until],
        ],
      ];
      for (const [sql, params] of cases) {
        await app.query('savepoint s');
        await expect(app.query(sql, params)).rejects.toThrow(/check/);
        await app.query('rollback to savepoint s');
      }
    }));
});

describe('cascade', () => {
  it('apagar um ingrediente apaga as ligações dele, e o produto continua', () =>
    inRolledBackTransaction(async () => {
      const { tenantId, ids } = await seedTenant();
      await app.query(`delete from menu_ingredients where tenant_id = $1 and id = $2`, [
        tenantId,
        ids.ingredient,
      ]);
      expect(await count('menu_product_ingredients')).toBe(0);
      expect(await count('menu_products')).toBe(1);
    }));
});

describe('order_items.kind = item', () => {
  async function insertOrderItem(
    tenantId: string,
    kind: string,
    sizeName: string | null,
  ): Promise<void> {
    const unitId = randomUUID();
    const orderId = randomUUID();
    await app.query(`insert into units (id, tenant_id, name) values ($1, $2, 'Matriz')`, [
      unitId,
      tenantId,
    ]);
    await app.query(
      `insert into orders (id, tenant_id, unit_id, number, fulfillment, payment_method, customer_name,
         customer_phone, subtotal_cents, total_cents, minutes_min, minutes_max,
         tracking_token_hash, idempotency_key)
       values ($1, $2, $3, 1, 'pickup', 'cash', 'Maria', '11999999999', 1000, 1000, 20, 40,
         sha256(convert_to($5, 'utf8')), $4)`,
      [orderId, tenantId, unitId, randomUUID(), randomUUID()],
    );
    await app.query(
      `insert into order_items (id, tenant_id, order_id, position, kind, quantity, name, size_name,
         unit_price_cents, total_cents, input, quote)
       values ($1, $2, $3, 0, $4, 1, 'Item', $5, 1000, 1000, '{}', '{}')`,
      [randomUUID(), tenantId, orderId, kind, sizeName],
    );
  }

  it('aceita kind item com e sem size_name', () =>
    inRolledBackTransaction(async () => {
      const tenantId = await createTenant();
      await setTenant(tenantId);
      await insertOrderItem(tenantId, 'item', 'Grande');
      await insertOrderItem(tenantId, 'item', null);
    }));

  it('kind pizza sem size_name continua recusado', () =>
    inRolledBackTransaction(async () => {
      const tenantId = await createTenant();
      await setTenant(tenantId);
      await expect(insertOrderItem(tenantId, 'pizza', null)).rejects.toThrow(
        /order_items_size_check/,
      );
    }));

  it('kind product com size_name continua recusado', () =>
    inRolledBackTransaction(async () => {
      const tenantId = await createTenant();
      await setTenant(tenantId);
      await expect(insertOrderItem(tenantId, 'product', 'Grande')).rejects.toThrow(
        /order_items_size_check/,
      );
    }));
});
