// Constraints e RLS do pedido (spec 006, seção 7; tarefa pedidos/migration).
// Roda como foodflow_app. Cada caso abre uma transação, define o tenant com
// set_config(..., true) e sempre faz rollback.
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

const TABLES = ['unit_order_counters', 'orders', 'order_items'] as const;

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

async function insertNeighborhood(tenantId: string, unitId: string): Promise<string> {
  const id = randomUUID();
  await app.query(
    `insert into unit_neighborhoods (id, tenant_id, unit_id, name, fee_cents)
     values ($1, $2, $3, 'Centro', 500)`,
    [id, tenantId, unitId],
  );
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

let nextNumber = 1;

/** Pedido válido de retirada em dinheiro (subtotal = total, sem endereço); `extra` sobrescreve colunas. */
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

async function insertItem(tenantId: string, orderId: string, extra: Extra = {}): Promise<void> {
  await insertRow('order_items', {
    id: randomUUID(),
    tenant_id: tenantId,
    order_id: orderId,
    position: 0,
    kind: 'product',
    quantity: 2,
    name: 'Refrigerante 2L',
    unit_price_cents: 1000,
    total_cents: 2000,
    input: '{}',
    quote: '{}',
    ...extra,
  });
}

const NEXT_NUMBER_SQL = `insert into unit_order_counters (tenant_id, unit_id, last_number)
  values ($1, $2, 1)
  on conflict (tenant_id, unit_id) do update set last_number = unit_order_counters.last_number + 1
  returning last_number`;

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

describe('pedido: constraints', () => {
  it('O1: pedido de retirada e de entrega com Pix passam, com os defaults', async () => {
    await inRolledBackTransaction(async () => {
      const { tenantId, unitId } = await setup();
      const neighborhoodId = await insertNeighborhood(tenantId, unitId);
      const pickup = await insertOrder(tenantId, unitId);
      const delivery = await insertOrder(tenantId, unitId, {
        fulfillment: 'delivery',
        payment_method: 'pix',
        pix_payload: '00020126580014br.gov.bcb.pix',
        address_line: 'Rua das Flores, 100',
        neighborhood_id: neighborhoodId,
        neighborhood_name: 'Centro',
        delivery_fee_cents: 500,
        total_cents: 5500,
      });
      const { rows } = await app.query(
        `select status, payment_status, channel, version from orders where id = any($1)`,
        [[pickup, delivery]],
      );
      expect(rows).toEqual([
        { status: 'pending', payment_status: 'pending', channel: 'storefront', version: 1 },
        { status: 'pending', payment_status: 'pending', channel: 'storefront', version: 1 },
      ]);
    });
  });

  it('O2: total diferente de subtotal + taxa viola orders_total_check', async () => {
    await inRolledBackTransaction(async () => {
      const { tenantId, unitId } = await setup();
      await expect(insertOrder(tenantId, unitId, { total_cents: 5001 })).rejects.toMatchObject({
        code: CHECK_VIOLATION,
        constraint: 'orders_total_check',
      });
    });
  });

  it('O3: retirada com endereço ou com taxa viola orders_pickup_check', async () => {
    await inRolledBackTransaction(async () => {
      const { tenantId, unitId } = await setup();
      const expected = { code: CHECK_VIOLATION, constraint: 'orders_pickup_check' };
      await rejects(
        () => insertOrder(tenantId, unitId, { address_line: 'Rua das Flores, 100' }),
        expected,
      );
      await rejects(
        () => insertOrder(tenantId, unitId, { delivery_fee_cents: 500, total_cents: 5500 }),
        expected,
      );
    });
  });

  it('O17: endereço em campos: entrega com CEP, entrega sem CEP e pedido antigo passam', async () => {
    await inRolledBackTransaction(async () => {
      const { tenantId, unitId } = await setup();
      const fields = {
        street: 'Rua das Flores',
        street_number: '10',
        district: 'Centro',
        city: 'São Paulo',
        state: 'SP',
      };
      const base = { fulfillment: 'delivery', address_line: 'Rua das Flores, 10' };
      await insertOrder(tenantId, unitId, { ...base, ...fields, postal_code: '01310100' });
      await insertOrder(tenantId, unitId, { ...base, ...fields });
      await insertOrder(tenantId, unitId, base);
    });
  });

  it('O18: endereço em campos incompleto, sem rua com CEP ou fora do formato é recusado', async () => {
    await inRolledBackTransaction(async () => {
      const { tenantId, unitId } = await setup();
      const base = { fulfillment: 'delivery', address_line: 'Rua das Flores, 10' };
      const fields = {
        street: 'Rua das Flores',
        street_number: '10',
        district: 'Centro',
        city: 'São Paulo',
        state: 'SP',
      };
      await rejects(() => insertOrder(tenantId, unitId, { ...base, street: 'Rua A' }), {
        code: CHECK_VIOLATION,
        constraint: 'orders_address_complete_check',
      });
      await rejects(() => insertOrder(tenantId, unitId, { ...base, ...fields, district: null }), {
        code: CHECK_VIOLATION,
        constraint: 'orders_address_complete_check',
      });
      await rejects(() => insertOrder(tenantId, unitId, { ...base, postal_code: '01310100' }), {
        code: CHECK_VIOLATION,
        constraint: 'orders_address_extras_check',
      });
      await rejects(
        () => insertOrder(tenantId, unitId, { ...base, ...fields, postal_code: '01310-100' }),
        { code: CHECK_VIOLATION, constraint: 'orders_postal_code_check' },
      );
      await rejects(() => insertOrder(tenantId, unitId, { ...base, ...fields, state: 'sp' }), {
        code: CHECK_VIOLATION,
        constraint: 'orders_state_check',
      });
    });
  });

  it('O19: retirada com qualquer coluna do endereço em campos viola orders_pickup_check', async () => {
    await inRolledBackTransaction(async () => {
      const { tenantId, unitId } = await setup();
      const fields = {
        street: 'Rua das Flores',
        street_number: '10',
        district: 'Centro',
        city: 'São Paulo',
        state: 'SP',
      };
      await rejects(() => insertOrder(tenantId, unitId, fields), {
        code: CHECK_VIOLATION,
        constraint: 'orders_pickup_check',
      });
    });
  });

  it('O4: entrega sem address_line viola orders_delivery_address_check', async () => {
    await inRolledBackTransaction(async () => {
      const { tenantId, unitId } = await setup();
      await expect(
        insertOrder(tenantId, unitId, { fulfillment: 'delivery' }),
      ).rejects.toMatchObject({
        code: CHECK_VIOLATION,
        constraint: 'orders_delivery_address_check',
      });
    });
  });

  it('O5: neighborhood_id sem neighborhood_name viola orders_neighborhood_check', async () => {
    await inRolledBackTransaction(async () => {
      const { tenantId, unitId } = await setup();
      const neighborhoodId = await insertNeighborhood(tenantId, unitId);
      await expect(
        insertOrder(tenantId, unitId, {
          fulfillment: 'delivery',
          address_line: 'Rua das Flores, 100',
          neighborhood_id: neighborhoodId,
        }),
      ).rejects.toMatchObject({ code: CHECK_VIOLATION, constraint: 'orders_neighborhood_check' });
    });
  });

  it('O6: troco no Pix ou menor que o total viola orders_change_check', async () => {
    await inRolledBackTransaction(async () => {
      const { tenantId, unitId } = await setup();
      const expected = { code: CHECK_VIOLATION, constraint: 'orders_change_check' };
      await rejects(
        () =>
          insertOrder(tenantId, unitId, {
            payment_method: 'pix',
            pix_payload: '00020126580014br.gov.bcb.pix',
            change_for_cents: 10000,
          }),
        expected,
      );
      await rejects(() => insertOrder(tenantId, unitId, { change_for_cents: 4000 }), expected);
    });
  });

  it('O7: Pix sem pix_payload e dinheiro com pix_payload violam orders_pix_check', async () => {
    await inRolledBackTransaction(async () => {
      const { tenantId, unitId } = await setup();
      const expected = { code: CHECK_VIOLATION, constraint: 'orders_pix_check' };
      await rejects(() => insertOrder(tenantId, unitId, { payment_method: 'pix' }), expected);
      await rejects(() => insertOrder(tenantId, unitId, { pix_payload: '0002' }), expected);
    });
  });

  it('O8: payment_status paid sem paid_at viola orders_paid_check', async () => {
    await inRolledBackTransaction(async () => {
      const { tenantId, unitId } = await setup();
      await expect(insertOrder(tenantId, unitId, { payment_status: 'paid' })).rejects.toMatchObject(
        { code: CHECK_VIOLATION, constraint: 'orders_paid_check' },
      );
    });
  });

  it('O9: status sem o motivo, sem finished_at ou sem accepted_at viola o check', async () => {
    await inRolledBackTransaction(async () => {
      const { tenantId, unitId } = await setup();
      await rejects(
        () => insertOrder(tenantId, unitId, { status: 'cancelled', finished_at: new Date() }),
        { code: CHECK_VIOLATION, constraint: 'orders_reason_check' },
      );
      await rejects(
        () => insertOrder(tenantId, unitId, { status: 'completed', accepted_at: new Date() }),
        { code: CHECK_VIOLATION, constraint: 'orders_finished_check' },
      );
      await rejects(() => insertOrder(tenantId, unitId, { status: 'preparing' }), {
        code: CHECK_VIOLATION,
        constraint: 'orders_accepted_check',
      });
    });
  });

  it('O10: cancelado com motivo e finished_at, sem accepted_at, passa', async () => {
    await inRolledBackTransaction(async () => {
      const { tenantId, unitId } = await setup();
      await expect(
        insertOrder(tenantId, unitId, {
          status: 'cancelled',
          status_reason: 'Sem resposta da loja',
          finished_at: new Date(),
        }),
      ).resolves.toEqual(expect.any(String));
    });
  });

  it('O11: telefone formatado e nome de 1 letra violam o check', async () => {
    await inRolledBackTransaction(async () => {
      const { tenantId, unitId } = await setup();
      await rejects(() => insertOrder(tenantId, unitId, { customer_phone: '(11) 98765-4321' }), {
        code: CHECK_VIOLATION,
        constraint: 'orders_customer_phone_check',
      });
      await rejects(() => insertOrder(tenantId, unitId, { customer_name: 'A' }), {
        code: CHECK_VIOLATION,
        constraint: 'orders_customer_name_check',
      });
    });
  });

  it('O12: mesmo number na unidade viola a unique; em outra unidade passa', async () => {
    await inRolledBackTransaction(async () => {
      const { tenantId, unitId } = await setup();
      const otherUnit = await insertUnit(tenantId);
      await insertOrder(tenantId, unitId, { number: 7 });
      await rejects(() => insertOrder(tenantId, unitId, { number: 7 }), {
        code: UNIQUE_VIOLATION,
      });
      await expect(insertOrder(tenantId, otherUnit, { number: 7 })).resolves.toEqual(
        expect.any(String),
      );
    });
  });

  it('O13: mesma idempotency_key no tenant viola a unique; em outro tenant passa', async () => {
    await inRolledBackTransaction(async () => {
      const key = randomUUID();
      const a = await setup();
      await insertOrder(a.tenantId, a.unitId, { idempotency_key: key });
      await rejects(() => insertOrder(a.tenantId, a.unitId, { idempotency_key: key }), {
        code: UNIQUE_VIOLATION,
      });
      const b = await setup();
      await expect(insertOrder(b.tenantId, b.unitId, { idempotency_key: key })).resolves.toEqual(
        expect.any(String),
      );
    });
  });

  it('O14: pedido do tenant A com unidade ou bairro do tenant B viola a FK', async () => {
    await inRolledBackTransaction(async () => {
      const tenantA = await createTenant();
      const tenantB = await createTenant();
      await setTenant(tenantB);
      const unitOfB = await insertUnit(tenantB);
      const neighborhoodOfB = await insertNeighborhood(tenantB, unitOfB);
      await setTenant(tenantA);
      const unitOfA = await insertUnit(tenantA);
      const expected = { code: FK_VIOLATION };
      await rejects(() => insertOrder(tenantA, unitOfB), expected);
      await rejects(
        () =>
          insertOrder(tenantA, unitOfA, {
            fulfillment: 'delivery',
            address_line: 'Rua das Flores, 100',
            neighborhood_id: neighborhoodOfB,
            neighborhood_name: 'Centro',
          }),
        expected,
      );
    });
  });

  it('O15: tracking_token_hash com 16 bytes viola o check', async () => {
    await inRolledBackTransaction(async () => {
      const { tenantId, unitId } = await setup();
      await expect(
        insertOrder(tenantId, unitId, { tracking_token_hash: randomBytes(16) }),
      ).rejects.toMatchObject({ code: CHECK_VIOLATION });
    });
  });

  it('O16: apagar a unidade de um pedido viola a FK', async () => {
    await inRolledBackTransaction(async () => {
      const { tenantId, unitId } = await setup();
      await insertOrder(tenantId, unitId);
      await expect(app.query('delete from units where id = $1', [unitId])).rejects.toMatchObject({
        code: FK_VIOLATION,
      });
    });
  });
});

describe('itens do pedido: constraints', () => {
  async function setupOrder() {
    const { tenantId, unitId } = await setup();
    const orderId = await insertOrder(tenantId, unitId);
    return { tenantId, orderId };
  }

  it('I1: pizza sem size_name e produto com size_name violam order_items_size_check', async () => {
    await inRolledBackTransaction(async () => {
      const { tenantId, orderId } = await setupOrder();
      const expected = { code: CHECK_VIOLATION, constraint: 'order_items_size_check' };
      await rejects(() => insertItem(tenantId, orderId, { kind: 'pizza' }), expected);
      await rejects(() => insertItem(tenantId, orderId, { size_name: 'Grande' }), expected);
    });
  });

  it('I2: total diferente de preço * quantidade viola order_items_total_check', async () => {
    await inRolledBackTransaction(async () => {
      const { tenantId, orderId } = await setupOrder();
      await expect(insertItem(tenantId, orderId, { total_cents: 1999 })).rejects.toMatchObject({
        code: CHECK_VIOLATION,
        constraint: 'order_items_total_check',
      });
    });
  });

  it('I3: input array, position 30 e quantity 51 violam o check', async () => {
    await inRolledBackTransaction(async () => {
      const { tenantId, orderId } = await setupOrder();
      await rejects(() => insertItem(tenantId, orderId, { input: '[]' }), {
        code: CHECK_VIOLATION,
        constraint: 'order_items_input_check',
      });
      await rejects(() => insertItem(tenantId, orderId, { position: 30 }), {
        code: CHECK_VIOLATION,
        constraint: 'order_items_position_check',
      });
      await rejects(() => insertItem(tenantId, orderId, { quantity: 51, total_cents: 51000 }), {
        code: CHECK_VIOLATION,
        constraint: 'order_items_quantity_check',
      });
    });
  });

  it('I4: duas linhas com a mesma position no pedido violam a unique', async () => {
    await inRolledBackTransaction(async () => {
      const { tenantId, orderId } = await setupOrder();
      await insertItem(tenantId, orderId, { position: 1 });
      await expect(insertItem(tenantId, orderId, { position: 1 })).rejects.toMatchObject({
        code: UNIQUE_VIOLATION,
      });
    });
  });
});

describe('contador e cancelamento automático', () => {
  it('N1: o insert do contador duas vezes na unidade devolve 1 e depois 2', async () => {
    await inRolledBackTransaction(async () => {
      const { tenantId, unitId } = await setup();
      const first = await app.query(NEXT_NUMBER_SQL, [tenantId, unitId]);
      const second = await app.query(NEXT_NUMBER_SQL, [tenantId, unitId]);
      expect(first.rows).toEqual([{ last_number: 1 }]);
      expect(second.rows).toEqual([{ last_number: 2 }]);
    });
  });

  it('N2: auto_cancel_minutes 4 e 61 violam o check; nulo e 10 passam', async () => {
    await inRolledBackTransaction(async () => {
      const { tenantId, unitId } = await setup();
      const insert = (value: number | null) =>
        app.query(
          `insert into unit_settings (tenant_id, unit_id, auto_cancel_minutes) values ($1, $2, $3)`,
          [tenantId, unitId, value],
        );
      await rejects(() => insert(4), { code: CHECK_VIOLATION });
      await rejects(() => insert(61), { code: CHECK_VIOLATION });
      await expect(insert(null)).resolves.toBeDefined();
      await app.query('delete from unit_settings where unit_id = $1', [unitId]);
      await expect(insert(10)).resolves.toBeDefined();
    });
  });
});

describe('pedido: RLS', () => {
  it('R1: sem tenant ou com outro tenant, as tabelas novas devolvem 0 linhas', async () => {
    await inRolledBackTransaction(async () => {
      const { tenantId, unitId } = await setup();
      const orderId = await insertOrder(tenantId, unitId);
      await insertItem(tenantId, orderId);
      await app.query(NEXT_NUMBER_SQL, [tenantId, unitId]);

      for (const table of TABLES) {
        const { rows } = await app.query(`select count(*)::int as n from ${table}`);
        expect(rows, table).toEqual([{ n: 1 }]);
      }

      await setTenant('');
      for (const table of TABLES) {
        const { rows } = await app.query(`select count(*)::int as n from ${table}`);
        expect(rows, `${table} sem tenant`).toEqual([{ n: 0 }]);
      }

      await setTenant(await createTenant());
      for (const table of TABLES) {
        const { rows } = await app.query(`select count(*)::int as n from ${table}`);
        expect(rows, `${table} outro tenant`).toEqual([{ n: 0 }]);
      }
    });
  });
});
