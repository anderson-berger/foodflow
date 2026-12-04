// A matriz papel × rota do painel de pedidos (B6), no molde do Z2 de units.routes.test.ts.
import { ROLE_PERMISSIONS, ROLES, type Permission, type Role } from '@foodflow/contracts';
import { sql } from 'kysely';
import { describe, expect, it, vi } from 'vitest';
import { addMembership } from '../../../../test/factories.js';
import { authApp, createLogin } from '../../../platform/auth/__tests__/helpers.js';
import { registeredRoutes } from '../../../platform/http/route.js';
import {
  inTenant,
  orderStore,
  ordersOf,
  postOrder,
  readyOrder,
  type OrderStore,
} from './fixtures.js';

// Cada login roda o scrypt de verdade, que é lento de propósito.
vi.setConfig({ testTimeout: 60_000 });

/** Cria um membro do tenant, com o escopo de unidades dado, e devolve o cookie da sessão. */
async function signInMember(
  app: ReturnType<typeof authApp>,
  tenantId: string,
  role: Role,
  unitIds: string[] = [],
): Promise<string> {
  const account = await createLogin();
  const membershipId = await addMembership(tenantId, account.id, role);
  if (unitIds.length > 0) {
    await inTenant(tenantId, (tx) =>
      tx
        .insertInto('membershipUnits')
        .values(unitIds.map((unitId) => ({ tenantId, membershipId, unitId })))
        .execute(),
    );
  }
  return app.signIn(account.email);
}

type Slot = 'pending' | 'accepted' | 'ready';

interface Endpoint {
  method: 'GET' | 'POST';
  /** O padrão registrado, para conferir a cobertura. */
  route: string;
  /** O pedido que a chamada usa; a URL sai dele. */
  slot?: Slot;
  url: (ids: Record<Slot, string>, unitId: string) => string;
  permission: Permission;
  body?: unknown;
}

const status = (to: string, extra: object = {}) => ({ version: 1, to, ...extra });

// Um pedido por chamada que muda estado: cada uma recebe o seu, no status que ela pede.
const ENDPOINTS: Endpoint[] = [
  {
    method: 'GET',
    route: '/staff/units/:unitId/orders',
    url: (_ids, unitId) => `/staff/units/${unitId}/orders`,
    permission: 'orders.read',
  },
  {
    method: 'GET',
    route: '/staff/orders/:id',
    slot: 'pending',
    url: (ids) => `/staff/orders/${ids.pending}`,
    permission: 'orders.read',
  },
  {
    method: 'POST',
    route: '/staff/orders/:id/status',
    slot: 'accepted',
    url: (ids) => `/staff/orders/${ids.accepted}/status`,
    permission: 'orders.advance',
    body: status('preparing'),
  },
  {
    method: 'POST',
    route: '/staff/orders/:id/status',
    slot: 'pending',
    url: (ids) => `/staff/orders/${ids.pending}/status`,
    permission: 'orders.manage',
    body: status('accepted'),
  },
  {
    method: 'POST',
    route: '/staff/orders/:id/status',
    slot: 'pending',
    url: (ids) => `/staff/orders/${ids.pending}/status`,
    permission: 'orders.manage',
    body: status('rejected', { reason: 'Fora da área' }),
  },
  {
    method: 'POST',
    route: '/staff/orders/:id/status',
    slot: 'ready',
    url: (ids) => `/staff/orders/${ids.ready}/status`,
    permission: 'orders.manage',
    body: status('completed'),
  },
  {
    method: 'POST',
    route: '/staff/orders/:id/status',
    slot: 'accepted',
    url: (ids) => `/staff/orders/${ids.accepted}/status`,
    permission: 'orders.manage',
    body: status('cancelled', { reason: 'Faltou massa' }),
  },
  {
    method: 'POST',
    route: '/staff/orders/:id/payment',
    slot: 'pending',
    url: (ids) => `/staff/orders/${ids.pending}/payment`,
    permission: 'orders.manage',
    body: { version: 1, paid: true },
  },
];

describe('B6. matriz papel × rota', () => {
  it('a lista cobre todas as rotas de /staff/orders e /staff/units/:unitId/orders', () => {
    authApp();
    const registered = registeredRoutes
      .filter(
        (r) =>
          r.path.startsWith('/staff/orders') ||
          (r.path.startsWith('/staff/units') && r.path.endsWith('/orders')),
      )
      .map((r) => `${r.method.toUpperCase()} ${r.path}`);
    const covered = new Set(ENDPOINTS.map((e) => `${e.method} ${e.route}`));
    expect([...covered].sort()).toEqual(registered.sort());
  });

  it.each(ROLES)('%s', async (role) => {
    const store = await orderStore();
    const app = authApp();
    // No escopo da unidade: aqui o que decide é só a permissão.
    const cookie = await signInMember(
      app,
      store.tenant.id,
      role,
      role === 'owner' ? [] : [store.unitId],
    );

    for (const endpoint of ENDPOINTS) {
      // Pedido novo a cada chamada: nenhuma depende do que a anterior fez.
      const ids = await freshOrders(store);
      const res = await app.request(endpoint.url(ids, store.unitId), {
        method: endpoint.method,
        cookie,
        ...(endpoint.body === undefined ? {} : { body: endpoint.body }),
      });
      const allowed = ROLE_PERMISSIONS[role].includes(endpoint.permission);
      const label = `${endpoint.method} ${endpoint.url(ids, store.unitId)} ${JSON.stringify(endpoint.body)}`;
      expect({ label: label.replace(/[0-9a-f-]{36}/g, ':id'), status: res.status }).toEqual({
        label: label.replace(/[0-9a-f-]{36}/g, ':id'),
        status: allowed ? 200 : 403,
      });
    }
  });
});

const phone = () => `119${String(Math.floor(Math.random() * 1e8)).padStart(8, '0')}`;

/** Um pedido `pending`, um `accepted` e um `ready` (retirada), todos novos. */
async function freshOrders(store: OrderStore): Promise<Record<Slot, string>> {
  const make = async (pickup: boolean) => {
    const body = await readyOrder(store, {
      customer: { name: 'Maria Souza', phone: phone() },
      ...(pickup ? { fulfillment: { type: 'pickup' } } : {}),
    });
    expect((await postOrder(store.host, body)).status).toBe(201);
    return (await ordersOf(store.tenant.id)).find((o) => o.idempotencyKey === body.idempotencyKey)!
      .id;
  };
  const [pending, accepted, ready] = [await make(false), await make(false), await make(true)];
  const force = (id: string, to: string) =>
    inTenant(store.tenant.id, (tx) =>
      tx
        .updateTable('orders')
        .set({ status: to, acceptedAt: sql<Date>`now()` })
        .where('id', '=', id)
        .execute(),
    );
  await force(accepted, 'accepted');
  await force(ready, 'ready');
  return { pending, accepted, ready };
}
