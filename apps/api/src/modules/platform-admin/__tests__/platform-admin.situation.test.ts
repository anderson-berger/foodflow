// Situação de cada restaurante (spec 010, 4.5, 154 e P12).
import { randomBytes, randomUUID } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import {
  addMembership,
  createAccount,
  createTenant,
  createUnitRaw,
} from '../../../../test/factories.js';
import { accountsRepo } from '../../../platform/db/global-repos/accounts.repo.js';
import { tenantDomainsRepo } from '../../../platform/db/global-repos/tenant-domains.repo.js';
import { getDb } from '../../../platform/db/kysely.js';
import { withTenant } from '../../../platform/db/with-tenant.js';
import { newId } from '../../../platform/ids.js';
import { getTenant, listTenants } from '../platform-admin.service.js';

vi.setConfig({ testTimeout: 30_000 });

// 15 de janeiro de 2027, 12:00 em São Paulo.
const NOW = new Date('2027-01-15T15:00:00.000Z');
const clock = { now: () => NOW };
const DAY = 24 * 60 * 60 * 1000;

async function store(timeZone = 'America/Sao_Paulo') {
  const tenant = await createTenant();
  await getDb().updateTable('tenants').set({ timeZone }).where('id', '=', tenant.id).execute();
  await tenantDomainsRepo.insert({
    host: `${tenant.slug}.loja.localhost`,
    tenantId: tenant.id,
    kind: 'platform',
  });
  const unitId = await createUnitRaw(tenant.id);
  return { tenant, unitId };
}
type Store = Awaited<ReturnType<typeof store>>;

async function order(
  s: Store,
  createdAt: Date,
  extra: { status?: 'pending' | 'cancelled'; autoCancelled?: boolean; statusReason?: string } = {},
) {
  const cancelled = extra.status === 'cancelled';
  await withTenant({ tenantId: s.tenant.id, accountId: null }, (tx) =>
    tx
      .insertInto('orders')
      .values({
        id: newId(),
        tenantId: s.tenant.id,
        unitId: s.unitId,
        number: Math.floor(Math.random() * 1_000_000),
        status: extra.status ?? 'pending',
        fulfillment: 'pickup',
        paymentMethod: 'cash',
        customerName: 'Maria',
        customerPhone: '11987654321',
        subtotalCents: 5000,
        totalCents: 5000,
        minutesMin: 20,
        minutesMax: 30,
        trackingTokenHash: randomBytes(32),
        idempotencyKey: randomUUID(),
        createdAt,
        ...(cancelled
          ? { finishedAt: createdAt, statusReason: extra.statusReason ?? 'Sem motivo' }
          : {}),
        autoCancelled: extra.autoCancelled ?? false,
      })
      .execute(),
  );
}

/** Direto no banco: o papel `support` já está no check, mas ainda não no contrato `Role`. */
async function supportMembership(tenantId: string, accountId: string): Promise<string> {
  const id = newId();
  await withTenant({ tenantId, accountId: null }, (tx) =>
    tx
      .insertInto('tenantMemberships')
      .values({ id, tenantId, accountId, role: 'support' })
      .execute(),
  );
  return id;
}

async function event(
  tenantId: string,
  occurredAt: Date,
  fields: { status?: 'pending' | 'processed' | 'dead'; attempts?: number },
) {
  await getDb()
    .insertInto('outboxEvents')
    .values({
      id: newId(),
      tenantId,
      aggregateType: 'order',
      aggregateId: newId(),
      type: 'order.created',
      payload: JSON.stringify({}),
      occurredAt,
      ...fields,
    })
    .execute();
}

async function situationOf(tenantId: string) {
  const { slug } = await getDb()
    .selectFrom('tenants')
    .select('slug')
    .where('id', '=', tenantId)
    .executeTakeFirstOrThrow();
  const page = await listTenants({ page: 1, pageSize: 20, q: slug }, 'test', clock);
  const row = page.items.find((t) => t.id === tenantId);
  expect(row).toBeDefined();
  return row!.situation;
}

describe('situação: pedidos', () => {
  it('P12: cada linha conta só os seus; auto-cancelado conta pela coluna, não pelo texto', async () => {
    const a = await store();
    const b = await store();
    await order(a, new Date('2027-01-10T15:00:00Z'));
    await order(a, new Date('2027-01-12T15:00:00Z'), {
      status: 'cancelled',
      autoCancelled: true,
      statusReason: 'Texto qualquer',
    });
    // Mesmo texto do cancelamento automático, mas sem a marca: não conta.
    await order(a, new Date('2027-01-13T15:00:00Z'), {
      status: 'cancelled',
      statusReason: 'Sem aceite',
    });
    await order(b, new Date('2027-01-05T15:00:00Z'));

    expect(await situationOf(a.tenant.id)).toMatchObject({
      lastOrderAt: '2027-01-13T15:00:00.000Z',
      ordersThisMonth: 3,
      autoCancelledThisMonth: 1,
    });
    expect(await situationOf(b.tenant.id)).toMatchObject({
      lastOrderAt: '2027-01-05T15:00:00.000Z',
      ordersThisMonth: 1,
      autoCancelledThisMonth: 0,
    });
  });

  it('sem pedidos: zeros e lastOrderAt nulo', async () => {
    const s = await store();
    expect(await situationOf(s.tenant.id)).toMatchObject({
      lastOrderAt: null,
      ordersThisMonth: 0,
      autoCancelledThisMonth: 0,
    });
  });

  it('virada de mês no fuso do tenant: 23:30 do dia 31 em São Paulo é do mês anterior', async () => {
    const s = await store('America/Sao_Paulo');
    // 31/12 23:30 em São Paulo = 01/01 02:30 UTC; 01/01 00:30 em São Paulo = 03:30 UTC.
    await order(s, new Date('2027-01-01T02:30:00Z'), { status: 'cancelled', autoCancelled: true });
    await order(s, new Date('2027-01-01T03:30:00Z'));

    const situation = await situationOf(s.tenant.id);
    expect(situation.ordersThisMonth).toBe(1);
    expect(situation.autoCancelledThisMonth).toBe(0);
    // O último pedido é o mais novo, de qualquer mês.
    expect(situation.lastOrderAt).toBe('2027-01-01T03:30:00.000Z');
  });

  it('o mesmo instante conta no mês em outro fuso: vale o fuso do tenant', async () => {
    const s = await store('America/Noronha');
    await order(s, new Date('2027-01-01T02:30:00Z'));
    expect((await situationOf(s.tenant.id)).ordersThisMonth).toBe(1);
  });
});

describe('situação: falhas do sistema', () => {
  it('conta dead e attempts > 0 dentro de 7 dias; não conta 8 dias, outro tenant nem evento limpo', async () => {
    const s = await store();
    const other = await store();
    await event(s.tenant.id, new Date(NOW.getTime() - 1 * DAY), { status: 'dead', attempts: 5 });
    await event(s.tenant.id, new Date(NOW.getTime() - 6 * DAY), { attempts: 2 });
    await event(s.tenant.id, new Date(NOW.getTime() - 2 * DAY), { status: 'processed' });
    await event(s.tenant.id, new Date(NOW.getTime() - 8 * DAY), { status: 'dead', attempts: 5 });
    await event(other.tenant.id, new Date(NOW.getTime() - 1 * DAY), { status: 'dead' });

    expect((await situationOf(s.tenant.id)).failures7d).toBe(2);
    expect((await situationOf(other.tenant.id)).failures7d).toBe(1);
  });
});

describe('situação: dono e suporte', () => {
  it('ownerAccess: pending sem senha, active depois do aceite', async () => {
    const s = await store();
    const owner = await accountsRepo.insert({
      id: newId(),
      email: `dono-${newId().slice(-12)}@foodflow.test`,
      name: 'Dono',
      passwordHash: null,
    });
    await addMembership(s.tenant.id, owner.id, 'owner');
    expect((await situationOf(s.tenant.id)).ownerAccess).toBe('pending');

    await getDb()
      .updateTable('accounts')
      .set({ passwordHash: 'hash-qualquer' })
      .where('id', '=', owner.id)
      .execute();
    expect((await situationOf(s.tenant.id)).ownerAccess).toBe('active');
  });

  it('activeSupport: membership support ativa aparece com o nome; desativada não', async () => {
    const s = await store();
    const ana = await createAccount();
    const beto = await createAccount();
    await supportMembership(s.tenant.id, ana.id);
    const disabled = await supportMembership(s.tenant.id, beto.id);
    await withTenant({ tenantId: s.tenant.id, accountId: null }, (tx) =>
      tx
        .updateTable('tenantMemberships')
        .set({ status: 'disabled' })
        .where('id', '=', disabled)
        .execute(),
    );

    expect((await situationOf(s.tenant.id)).activeSupport).toEqual([
      { accountId: ana.id, name: ana.name },
    ]);
  });

  it('o detalhe traz a mesma situação', async () => {
    const s = await store();
    await order(s, new Date('2027-01-10T15:00:00Z'));
    const detail = await getTenant(s.tenant.id, randomUUID(), {
      env: 'test',
      adminUrl: 'http://localhost:9000',
      clock,
    });
    expect(detail.situation).toMatchObject({ ordersThisMonth: 1, failures7d: 0 });
  });
});
