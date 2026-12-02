// Constraints e RLS do catálogo geral (spec 004, seção 6; tarefa 004/T01).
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
  'product_categories',
  'products',
  'product_variants',
  'product_option_groups',
  'product_option_items',
  'product_option_group_links',
  'catalog_settings',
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

type SoldOutFields = { soldOut?: boolean; soldOutUntil?: string | null };

async function insertCategory(tenantId: string): Promise<string> {
  const id = randomUUID();
  await app.query(
    `insert into product_categories (id, tenant_id, name) values ($1, $2, 'Bebidas')`,
    [id, tenantId],
  );
  return id;
}

async function insertProduct(
  tenantId: string,
  categoryId: string,
  fields: SoldOutFields = {},
): Promise<string> {
  const id = randomUUID();
  await app.query(
    `insert into products (id, tenant_id, category_id, name, sold_out, sold_out_until)
     values ($1, $2, $3, 'Refrigerante', $4, $5)`,
    [id, tenantId, categoryId, fields.soldOut ?? false, fields.soldOutUntil ?? null],
  );
  return id;
}

async function insertVariant(
  tenantId: string,
  productId: string,
  fields: SoldOutFields & { priceCents?: number } = {},
): Promise<string> {
  const id = randomUUID();
  await app.query(
    `insert into product_variants (id, tenant_id, product_id, name, price_cents, sold_out, sold_out_until)
     values ($1, $2, $3, '2 L', $4, $5, $6)`,
    [
      id,
      tenantId,
      productId,
      fields.priceCents ?? 1200,
      fields.soldOut ?? false,
      fields.soldOutUntil ?? null,
    ],
  );
  return id;
}

async function insertGroup(tenantId: string, minSelect = 0, maxSelect = 1): Promise<string> {
  const id = randomUUID();
  await app.query(
    `insert into product_option_groups (id, tenant_id, name, min_select, max_select)
     values ($1, $2, 'Gelo', $3, $4)`,
    [id, tenantId, minSelect, maxSelect],
  );
  return id;
}

async function insertItem(
  tenantId: string,
  groupId: string,
  fields: SoldOutFields & { priceCents?: number } = {},
): Promise<string> {
  const id = randomUUID();
  await app.query(
    `insert into product_option_items (id, tenant_id, group_id, name, price_cents, sold_out, sold_out_until)
     values ($1, $2, $3, 'Com gelo', $4, $5, $6)`,
    [
      id,
      tenantId,
      groupId,
      fields.priceCents ?? 0,
      fields.soldOut ?? false,
      fields.soldOutUntil ?? null,
    ],
  );
  return id;
}

async function insertLink(tenantId: string, productId: string, groupId: string): Promise<void> {
  await app.query(
    `insert into product_option_group_links (tenant_id, product_id, group_id) values ($1, $2, $3)`,
    [tenantId, productId, groupId],
  );
}

/** Uma linha em cada uma das sete tabelas novas, no tenant atual. */
async function insertFullCatalog(tenantId: string): Promise<void> {
  const categoryId = await insertCategory(tenantId);
  const productId = await insertProduct(tenantId, categoryId);
  await insertVariant(tenantId, productId);
  const groupId = await insertGroup(tenantId);
  await insertItem(tenantId, groupId);
  await insertLink(tenantId, productId, groupId);
  await app.query(`insert into catalog_settings (tenant_id) values ($1)`, [tenantId]);
}

/** Tabelas de pizza: sabor e opção de pizza, com os campos de esgotado passados à mão. */
async function insertPizzaFlavor(tenantId: string, fields: SoldOutFields = {}): Promise<string> {
  const tierId = randomUUID();
  await app.query(`insert into price_tiers (id, tenant_id, name) values ($1, $2, 'Tradicional')`, [
    tierId,
    tenantId,
  ]);
  const id = randomUUID();
  await app.query(
    `insert into pizza_flavors (id, tenant_id, name, category, tier_id, sold_out, sold_out_until)
     values ($1, $2, 'Calabresa', 'savory', $3, $4, $5)`,
    [id, tenantId, tierId, fields.soldOut ?? false, fields.soldOutUntil ?? null],
  );
  return id;
}

async function insertPizzaOptionItem(
  tenantId: string,
  fields: SoldOutFields = {},
): Promise<string> {
  const groupId = randomUUID();
  await app.query(
    `insert into option_groups (id, tenant_id, name, min_select, max_select)
     values ($1, $2, 'Borda', 1, 1)`,
    [groupId, tenantId],
  );
  const id = randomUUID();
  await app.query(
    `insert into option_items (id, tenant_id, group_id, name, sold_out, sold_out_until)
     values ($1, $2, $3, 'Catupiry', $4, $5)`,
    [id, tenantId, groupId, fields.soldOut ?? false, fields.soldOutUntil ?? null],
  );
  return id;
}

const CHECK_VIOLATION = '23514';
const FK_VIOLATION = '23503';

describe('catálogo geral: constraints', () => {
  it('T1: produto do tenant A apontando para uma categoria do tenant B → erro de FK', async () => {
    await inRolledBackTransaction(async () => {
      const tenantA = await createTenant();
      const tenantB = await createTenant();
      await setTenant(tenantB);
      const categoryOfB = await insertCategory(tenantB);
      await setTenant(tenantA);

      await expect(insertProduct(tenantA, categoryOfB)).rejects.toMatchObject({
        code: FK_VIOLATION,
        table: 'products',
      });
    });
  });

  it('T2: variação do tenant A apontando para um produto do tenant B → erro de FK', async () => {
    await inRolledBackTransaction(async () => {
      const tenantA = await createTenant();
      const tenantB = await createTenant();
      await setTenant(tenantB);
      const productOfB = await insertProduct(tenantB, await insertCategory(tenantB));
      await setTenant(tenantA);

      await expect(insertVariant(tenantA, productOfB)).rejects.toMatchObject({
        code: FK_VIOLATION,
        table: 'product_variants',
      });
    });
  });

  it('T3: ligação do tenant A com um grupo do tenant B → erro de FK', async () => {
    await inRolledBackTransaction(async () => {
      const tenantA = await createTenant();
      const tenantB = await createTenant();
      await setTenant(tenantB);
      const groupOfB = await insertGroup(tenantB);
      await setTenant(tenantA);
      const productOfA = await insertProduct(tenantA, await insertCategory(tenantA));

      await expect(insertLink(tenantA, productOfA, groupOfB)).rejects.toMatchObject({
        code: FK_VIOLATION,
        table: 'product_option_group_links',
      });
    });
  });

  it.each([-1, 1_000_001])(
    'T4: variação com price_cents = %i → erro de check',
    async (priceCents) => {
      await inRolledBackTransaction(async () => {
        const tenantId = await createTenant();
        await setTenant(tenantId);
        const productId = await insertProduct(tenantId, await insertCategory(tenantId));
        await expect(insertVariant(tenantId, productId, { priceCents })).rejects.toMatchObject({
          code: CHECK_VIOLATION,
          constraint: 'product_variants_price_cents_check',
        });
      });
    },
  );

  it('T5: opção de produto com price_cents = -1 → erro de check', async () => {
    await inRolledBackTransaction(async () => {
      const tenantId = await createTenant();
      await setTenant(tenantId);
      const groupId = await insertGroup(tenantId);
      await expect(insertItem(tenantId, groupId, { priceCents: -1 })).rejects.toMatchObject({
        code: CHECK_VIOLATION,
        constraint: 'product_option_items_price_cents_check',
      });
    });
  });

  it('T6: min_select = 2 e max_select = 1 → erro de check', async () => {
    await inRolledBackTransaction(async () => {
      const tenantId = await createTenant();
      await setTenant(tenantId);
      await expect(insertGroup(tenantId, 2, 1)).rejects.toMatchObject({
        code: CHECK_VIOLATION,
        constraint: 'product_option_groups_check',
      });
    });
  });

  // [tabela, constraint, insere uma linha com os campos de esgotado dados]
  const soldOutCases: Array<
    [string, string, (tenantId: string, f: SoldOutFields) => Promise<unknown>]
  > = [
    ['products', 'products_check', async (t, f) => insertProduct(t, await insertCategory(t), f)],
    [
      'product_variants',
      'product_variants_check',
      async (t, f) => insertVariant(t, await insertProduct(t, await insertCategory(t)), f),
    ],
    [
      'product_option_items',
      'product_option_items_check',
      async (t, f) => insertItem(t, await insertGroup(t), f),
    ],
    ['pizza_flavors', 'pizza_flavors_sold_out_check', (t, f) => insertPizzaFlavor(t, f)],
    ['option_items', 'option_items_sold_out_check', (t, f) => insertPizzaOptionItem(t, f)],
  ];

  it.each(soldOutCases)(
    'T7: %s com sold_out = false e sold_out_until preenchido → erro de check',
    async (_table, constraint, insert) => {
      await inRolledBackTransaction(async () => {
        const tenantId = await createTenant();
        await setTenant(tenantId);
        await expect(
          insert(tenantId, { soldOut: false, soldOutUntil: '2026-12-21T03:00:00Z' }),
        ).rejects.toMatchObject({ code: CHECK_VIOLATION, constraint });
      });
    },
  );

  it.each([null, '2026-12-21T03:00:00Z'])(
    'T8: produto com sold_out = true e sold_out_until = %j passa',
    async (soldOutUntil) => {
      await inRolledBackTransaction(async () => {
        const tenantId = await createTenant();
        await setTenant(tenantId);
        const id = await insertProduct(tenantId, await insertCategory(tenantId), {
          soldOut: true,
          soldOutUntil,
        });
        const { rows } = await app.query(
          'select sold_out, sold_out_until is not null as has_until from products where id = $1',
          [id],
        );
        expect(rows).toEqual([{ sold_out: true, has_until: soldOutUntil !== null }]);
      });
    },
  );

  it("T9: catalog_settings com sold_out_mode = 'forever' → erro de check", async () => {
    await inRolledBackTransaction(async () => {
      const tenantId = await createTenant();
      await setTenant(tenantId);
      await expect(
        app.query(
          `insert into catalog_settings (tenant_id, sold_out_mode) values ($1, 'forever')`,
          [tenantId],
        ),
      ).rejects.toMatchObject({
        code: CHECK_VIOLATION,
        constraint: 'catalog_settings_sold_out_mode_check',
      });
    });
  });

  it("T10: catalog_settings sem sold_out_mode grava 'next_day'", async () => {
    await inRolledBackTransaction(async () => {
      const tenantId = await createTenant();
      await setTenant(tenantId);
      await app.query(`insert into catalog_settings (tenant_id) values ($1)`, [tenantId]);
      const { rows } = await app.query('select sold_out_mode from catalog_settings');
      expect(rows).toEqual([{ sold_out_mode: 'next_day' }]);
    });
  });

  it('T11: sabor de pizza sem as colunas novas → featured e sold_out falsos, sold_out_until nulo', async () => {
    await inRolledBackTransaction(async () => {
      const tenantId = await createTenant();
      await setTenant(tenantId);
      const tierId = randomUUID();
      await app.query(
        `insert into price_tiers (id, tenant_id, name) values ($1, $2, 'Tradicional')`,
        [tierId, tenantId],
      );
      const id = randomUUID();
      await app.query(
        `insert into pizza_flavors (id, tenant_id, name, category, tier_id)
         values ($1, $2, 'Calabresa', 'savory', $3)`,
        [id, tenantId, tierId],
      );
      const { rows } = await app.query(
        'select featured, sold_out, sold_out_until from pizza_flavors where id = $1',
        [id],
      );
      expect(rows).toEqual([{ featured: false, sold_out: false, sold_out_until: null }]);
    });
  });

  it('T12: apagar um produto que tem variação → erro de FK (sem cascade)', async () => {
    await inRolledBackTransaction(async () => {
      const tenantId = await createTenant();
      await setTenant(tenantId);
      const productId = await insertProduct(tenantId, await insertCategory(tenantId));
      await insertVariant(tenantId, productId);
      await expect(
        app.query('delete from products where id = $1', [productId]),
      ).rejects.toMatchObject({ code: FK_VIOLATION, table: 'product_variants' });
    });
  });
});

describe('catálogo geral: RLS', () => {
  it('R1: sem tenant definido, select em cada tabela nova devolve 0 linhas', async () => {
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
