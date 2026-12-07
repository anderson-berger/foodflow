// Constraints e RLS do cupom e do desconto no pedido (spec 008, seção 5;
// tarefa cupons/migration). Roda como foodflow_app. Cada caso abre uma
// transação, define o tenant com set_config(..., true) e sempre faz rollback.
import { randomBytes, randomUUID } from 'node:crypto';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const url = process.env.DATABASE_URL;
if (!url) throw new Error('Defina DATABASE_URL (no devcontainer ela já vem definida).');

const app = new pg.Client({ connectionString: url });

beforeAll(() => app.connect());
afterAll(() => app.end());

const CHECK_VIOLATION = '23514';
const FK_VIOLATION = '23503';
const UNIQUE_VIOLATION = '23505';
const RLS_VIOLATION = '42501';

type Extra = Record<string, string | number | boolean | Buffer | Date | null>;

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

async function insertUnit(tenantId: string): Promise<string> {
  const id = randomUUID();
  await app.query(`insert into units (id, tenant_id, name) values ($1, $2, 'Matriz')`, [
    id,
    tenantId,
  ]);
  return id;
}

async function insertRow(table: string, row: Extra): Promise<void> {
  const cols = Object.keys(row);
  const params = cols.map((_, i) => `$${i + 1}`).join(', ');
  await app.query(
    `insert into ${table} (${cols.join(', ')}) values (${params})`,
    Object.values(row),
  );
}

/** Cupom válido de 10% com código ABC10; `extra` sobrescreve colunas. */
async function insertCoupon(tenantId: string, extra: Extra = {}): Promise<string> {
  const id = randomUUID();
  await insertRow('coupons', {
    id,
    tenant_id: tenantId,
    code: 'ABC10',
    kind: 'percent',
    percent: 10,
    ...extra,
  });
  return id;
}

let nextNumber = 1;

/** Pedido válido de retirada sem cupom (subtotal 5 000); `extra` sobrescreve colunas. */
async function insertOrder(tenantId: string, unitId: string, extra: Extra = {}): Promise<string> {
  const id = randomUUID();
  await insertRow('orders', {
    id,
    tenant_id: tenantId,
    unit_id: unitId,
    number: nextNumber++,
    fulfillment: 'pickup',
    payment_method: 'cash',
    customer_name: 'Maria Silva',
    customer_phone: '11987654321',
    subtotal_cents: 5000,
    delivery_fee_cents: 0,
    total_cents: 5000,
    minutes_min: 20,
    minutes_max: 30,
    tracking_token_hash: randomBytes(32),
    idempotency_key: randomUUID(),
    ...extra,
  });
  return id;
}

/** Cenário padrão: tenant definido, com uma unidade. */
async function setup(): Promise<{ tenantId: string; unitId: string }> {
  const tenantId = await createTenant();
  await setTenant(tenantId);
  const unitId = await insertUnit(tenantId);
  return { tenantId, unitId };
}

/** Roda `run` com savepoint, para o caso poder falhar mais de uma vez na mesma transação. */
async function rejects(run: () => Promise<unknown>, expected: Record<string, string>) {
  await app.query('savepoint caso');
  await expect(run()).rejects.toMatchObject(expected);
  await app.query('rollback to savepoint caso');
}

const check = (constraint: string) => ({ code: CHECK_VIOLATION, constraint });

describe('cupom: constraints', () => {
  it('M1: percent e fixed válidos gravam', async () => {
    await inRolledBackTransaction(async () => {
      const { tenantId } = await setup();
      await expect(insertCoupon(tenantId)).resolves.toBeDefined();
      await expect(
        insertCoupon(tenantId, {
          code: 'FIXO15',
          kind: 'fixed',
          percent: null,
          amount_cents: 1500,
          min_order_cents: 4000,
        }),
      ).resolves.toBeDefined();
    });
  });

  it('M2: fixed com mínimo igual ao desconto e percent fora de 1 a 99 são recusados', async () => {
    await inRolledBackTransaction(async () => {
      const { tenantId } = await setup();
      await rejects(
        () =>
          insertCoupon(tenantId, {
            kind: 'fixed',
            percent: null,
            amount_cents: 2000,
            min_order_cents: 2000,
          }),
        check('coupons_fixed_min_check'),
      );
      await rejects(() => insertCoupon(tenantId, { percent: 100 }), check('coupons_percent_check'));
      await rejects(() => insertCoupon(tenantId, { percent: 0 }), check('coupons_percent_check'));
    });
  });

  it('M3: só o campo do tipo pode ser preenchido', async () => {
    await inRolledBackTransaction(async () => {
      const { tenantId } = await setup();
      await rejects(
        () => insertCoupon(tenantId, { amount_cents: 1000, min_order_cents: 3000 }),
        check('coupons_rule_check'),
      );
      await rejects(
        () => insertCoupon(tenantId, { kind: 'fixed', percent: null, amount_cents: null }),
        check('coupons_rule_check'),
      );
    });
  });

  it('M4: código fora do formato é recusado', async () => {
    await inRolledBackTransaction(async () => {
      const { tenantId } = await setup();
      for (const code of ['abc', 'AB', 'PROMO-10']) {
        await rejects(() => insertCoupon(tenantId, { code }), check('coupons_code_check'));
      }
    });
  });

  it('M5: starts_on depois de ends_on é recusado; iguais gravam', async () => {
    await inRolledBackTransaction(async () => {
      const { tenantId } = await setup();
      await rejects(
        () => insertCoupon(tenantId, { starts_on: '2027-02-02', ends_on: '2027-02-01' }),
        check('coupons_dates_check'),
      );
      await expect(
        insertCoupon(tenantId, { starts_on: '2027-02-01', ends_on: '2027-02-01' }),
      ).resolves.toBeDefined();
    });
  });

  it('M6: código único entre os não arquivados, por tenant', async () => {
    await inRolledBackTransaction(async () => {
      const { tenantId } = await setup();
      const first = await insertCoupon(tenantId);
      await rejects(() => insertCoupon(tenantId), {
        code: UNIQUE_VIOLATION,
        constraint: 'coupons_code_key',
      });

      const other = await createTenant();
      await setTenant(other);
      await expect(insertCoupon(other)).resolves.toBeDefined();

      await setTenant(tenantId);
      await app.query('update coupons set archived_at = now() where id = $1', [first]);
      await expect(insertCoupon(tenantId)).resolves.toBeDefined();
    });
  });

  it('M7: só um divulgado por tenant, e divulgado não pode estar arquivado', async () => {
    await inRolledBackTransaction(async () => {
      const { tenantId } = await setup();
      await insertCoupon(tenantId, { code: 'UM10', featured: true });
      await rejects(() => insertCoupon(tenantId, { code: 'DOIS10', featured: true }), {
        code: UNIQUE_VIOLATION,
        constraint: 'coupons_featured_key',
      });
      await rejects(
        () => insertCoupon(tenantId, { code: 'TRES10', featured: true, archived_at: new Date() }),
        check('coupons_featured_check'),
      );
    });
  });
});

describe('cupom: desconto no pedido', () => {
  it('M8: pedido sem cupom grava com desconto 0', async () => {
    await inRolledBackTransaction(async () => {
      const { tenantId, unitId } = await setup();
      const id = await insertOrder(tenantId, unitId);
      const { rows } = await app.query(
        'select discount_cents, coupon_id, coupon_code, total_cents - (subtotal_cents + delivery_fee_cents) as diff from orders where id = $1',
        [id],
      );
      expect(rows).toEqual([{ discount_cents: 0, coupon_id: null, coupon_code: null, diff: 0 }]);
    });
  });

  it('M9: pedido com cupom e total descontado grava', async () => {
    await inRolledBackTransaction(async () => {
      const { tenantId, unitId } = await setup();
      const couponId = await insertCoupon(tenantId);
      const id = await insertOrder(tenantId, unitId, {
        coupon_id: couponId,
        coupon_code: 'ABC10',
        discount_cents: 1500,
        total_cents: 3500,
      });
      const { rows } = await app.query(
        'select coupon_code, discount_cents, total_cents from orders where id = $1',
        [id],
      );
      expect(rows).toEqual([{ coupon_code: 'ABC10', discount_cents: 1500, total_cents: 3500 }]);
    });
  });

  it('M10: total, desconto e cupom incoerentes são recusados', async () => {
    await inRolledBackTransaction(async () => {
      const { tenantId, unitId } = await setup();
      const couponId = await insertCoupon(tenantId);
      const withCoupon = { coupon_id: couponId, coupon_code: 'ABC10' };

      await rejects(
        () =>
          insertOrder(tenantId, unitId, { ...withCoupon, discount_cents: 1500, total_cents: 5000 }),
        check('orders_total_check'),
      );
      await rejects(
        () => insertOrder(tenantId, unitId, { discount_cents: 500, total_cents: 4500 }),
        check('orders_discount_check'),
      );
      await rejects(
        () => insertOrder(tenantId, unitId, { coupon_id: couponId }),
        check('orders_coupon_check'),
      );
      await rejects(
        () => insertOrder(tenantId, unitId, withCoupon),
        check('orders_discount_check'),
      );
      await rejects(
        () =>
          insertOrder(tenantId, unitId, { ...withCoupon, discount_cents: 5000, total_cents: 0 }),
        check('orders_discount_check'),
      );
    });
  });

  it('M11: cupom de outro tenant é recusado pela FK composta', async () => {
    await inRolledBackTransaction(async () => {
      const other = await createTenant();
      await setTenant(other);
      const foreignCoupon = await insertCoupon(other);

      const { tenantId, unitId } = await setup();
      await rejects(
        () =>
          insertOrder(tenantId, unitId, {
            coupon_id: foreignCoupon,
            coupon_code: 'ABC10',
            discount_cents: 1500,
            total_cents: 3500,
          }),
        { code: FK_VIOLATION, constraint: 'orders_coupon_fkey' },
      );
    });
  });
});

describe('cupom: RLS', () => {
  it('M12: sem tenant ou com outro tenant, 0 linhas; insert de outro tenant dá 42501', async () => {
    await inRolledBackTransaction(async () => {
      const { tenantId } = await setup();
      await insertCoupon(tenantId);

      const count = async (): Promise<{ n: number }[]> => {
        const { rows } = await app.query<{ n: number }>('select count(*)::int as n from coupons');
        return rows;
      };
      expect(await count()).toEqual([{ n: 1 }]);

      await setTenant('');
      expect(await count()).toEqual([{ n: 0 }]);

      const other = await createTenant();
      await setTenant(other);
      expect(await count()).toEqual([{ n: 0 }]);

      await rejects(() => insertCoupon(tenantId, { code: 'XYZ10' }), { code: RLS_VIOLATION });
    });
  });
});
