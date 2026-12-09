// Constraints da migration da 010 (spec 010, seção 5; tarefa plataforma/acesso).
// Roda como foodflow_app. Cada caso abre uma transação e a desfaz no fim.
import { randomBytes, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const url = process.env.DATABASE_URL;
if (!url) throw new Error('Defina DATABASE_URL (no devcontainer ela já vem definida).');

const app = new pg.Client({ connectionString: url });

beforeAll(() => app.connect());
afterAll(() => app.end());

const CHECK_VIOLATION = '23514';

type Extra = Record<string, string | number | boolean | Buffer | Date | null>;

async function inTransaction(run: () => Promise<void>): Promise<void> {
  await app.query('begin');
  try {
    await run();
  } finally {
    await app.query('rollback');
  }
}

async function insertRow(table: string, row: Extra): Promise<void> {
  const cols = Object.keys(row);
  const params = cols.map((_, i) => `$${i + 1}`).join(', ');
  await app.query(
    `insert into ${table} (${cols.join(', ')}) values (${params})`,
    Object.values(row),
  );
}

async function createTenant(extra: Extra = {}): Promise<string> {
  const id = randomUUID();
  await insertRow('tenants', { id, slug: `t-${id.slice(0, 8)}`, name: 'Tenant', ...extra });
  return id;
}

async function createAccount(): Promise<string> {
  const id = randomUUID();
  await insertRow('accounts', {
    id,
    email: `${id.slice(0, 12)}@foodflow.test`,
    name: 'Conta',
    password_hash: 'sem-senha',
  });
  return id;
}

/** Roda `run` com savepoint, para o caso poder falhar mais de uma vez na mesma transação. */
async function rejects(run: () => Promise<unknown>, expected: Record<string, string>) {
  await app.query('savepoint caso');
  await expect(run()).rejects.toMatchObject(expected);
  await app.query('rollback to savepoint caso');
}

const check = (constraint: string) => ({ code: CHECK_VIOLATION, constraint });

const newSession = (accountId: string, appName: string): Extra => ({
  id: randomUUID(),
  token_hash: randomBytes(32),
  account_id: accountId,
  app: appName,
  last_seen_at: new Date(),
  expires_at: new Date(Date.now() + 3600_000),
});

describe('admin da plataforma: constraints', () => {
  it("M10: sessions.app aceita 'platform' e recusa 'outro'", async () => {
    await inTransaction(async () => {
      const accountId = await createAccount();
      await insertRow('sessions', newSession(accountId, 'platform'));
      await rejects(
        () => insertRow('sessions', newSession(accountId, 'outro')),
        check('sessions_app_check'),
      );
    });
  });

  it("M11: membership com role 'support' grava", async () => {
    await inTransaction(async () => {
      const tenantId = await createTenant();
      const accountId = await createAccount();
      await app.query(`select set_config('app.tenant_id', $1, true)`, [tenantId]);
      await insertRow('tenant_memberships', {
        id: randomUUID(),
        tenant_id: tenantId,
        account_id: accountId,
        role: 'support',
      });
    });
  });

  it('M12: store_model, padrão e limite do plano', async () => {
    await inTransaction(async () => {
      const tenantId = await createTenant();
      const { rows } = await app.query<{ store_model: string }>(
        'select store_model from tenants where id = $1',
        [tenantId],
      );
      expect(rows[0]!.store_model).toBe('standard');
      await rejects(() => createTenant({ store_model: 'x' }), check('tenants_store_model_check'));
      await rejects(() => createTenant({ plan: 'p'.repeat(41) }), check('tenants_plan_check'));
    });
  });

  it("M13: platform_audit recusa action 'x'", async () => {
    await inTransaction(async () => {
      const operatorId = await createAccount();
      await rejects(
        () =>
          insertRow('platform_audit', {
            id: randomUUID(),
            operator_account_id: operatorId,
            tenant_id: null,
            action: 'x',
          }),
        check('platform_audit_action_check'),
      );
      await insertRow('platform_audit', {
        id: randomUUID(),
        operator_account_id: operatorId,
        tenant_id: null,
        action: 'tenant.create',
      });
    });
  });

  it('M14: o backfill marca só o pedido auto-cancelado antigo', async () => {
    // O update da migration, lido do próprio arquivo: a migration já rodou, então o teste
    // cria os pedidos "antigos" e reaplica o comando.
    const migration = readFileSync(
      new URL('../migrations/20270103000001_platform_admin.sql', import.meta.url),
      'utf8',
    );
    const backfill = /^update orders set auto_cancelled = true[^;]*;/m.exec(migration)?.[0];
    expect(backfill).toBeDefined();

    await inTransaction(async () => {
      const tenantId = await createTenant();
      await app.query(`select set_config('app.tenant_id', $1, true)`, [tenantId]);
      const unitId = randomUUID();
      await insertRow('units', { id: unitId, tenant_id: tenantId, name: 'Matriz' });
      let number = 1;
      const order = async (extra: Extra): Promise<string> => {
        const id = randomUUID();
        await insertRow('orders', {
          id,
          tenant_id: tenantId,
          unit_id: unitId,
          number: number++,
          fulfillment: 'pickup',
          payment_method: 'cash',
          customer_name: 'Maria Silva',
          customer_phone: '11987654321',
          subtotal_cents: 5000,
          total_cents: 5000,
          minutes_min: 20,
          minutes_max: 30,
          tracking_token_hash: randomBytes(32),
          idempotency_key: randomUUID(),
          ...extra,
        });
        return id;
      };
      const auto = await order({
        status: 'cancelled',
        finished_at: new Date(),
        status_reason: 'O restaurante não confirmou o pedido a tempo',
      });
      const manual = await order({
        status: 'cancelled',
        finished_at: new Date(),
        status_reason: 'Cliente desistiu',
      });
      const pending = await order({});

      await app.query(backfill!);

      const { rows } = await app.query<{ id: string; auto_cancelled: boolean }>(
        'select id, auto_cancelled from orders where tenant_id = $1',
        [tenantId],
      );
      const byId = new Map(rows.map((r) => [r.id, r.auto_cancelled]));
      expect(byId.get(auto)).toBe(true);
      expect(byId.get(manual)).toBe(false);
      expect(byId.get(pending)).toBe(false);
    });
  });
});
