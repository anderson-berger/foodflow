// Isolamento por tenant e por escopo de unidade (spec 000, seção 15: U5 e Z3).
import { describe, expect, it, vi } from 'vitest';
import { createUnitRaw } from '../../../../test/factories.js';
import { authApp, errorCode } from '../../../platform/auth/__tests__/helpers.js';
import { registeredRoutes } from '../../../platform/http/route.js';
import { newId } from '../../../platform/ids.js';
import { eventsOf, openAllWeek, signInMember, tenantWithUnit, unitRow } from './fixtures.js';

// Cada login roda o scrypt de verdade, que é lento de propósito.
vi.setConfig({ testTimeout: 30_000 });

const SETTINGS = {
  version: 0,
  deliveryMode: 'off',
  deliveryFeeCents: null,
  pickupEnabled: true,
  minOrderCents: 0,
  deliveryMinutes: null,
  pickupMinutes: { min: 20, max: 30 },
  payments: { cash: true, pix: false, credit: false, debit: false, mealVoucher: false },
  pix: null,
  autoCancelMinutes: null,
};

/** Todo endpoint com :unitId. Rota nova sem entrada aqui faz o primeiro teste falhar. */
const BY_ID = [
  { method: 'GET', path: '/staff/units/:unitId' },
  { method: 'PATCH', path: '/staff/units/:unitId', body: { version: 1, name: 'Invadida' } },
  { method: 'POST', path: '/staff/units/:unitId/open' },
  { method: 'POST', path: '/staff/units/:unitId/close' },
  { method: 'GET', path: '/staff/units/:unitId/operation' },
  { method: 'PUT', path: '/staff/units/:unitId/shifts', body: { shifts: [] } },
  { method: 'PUT', path: '/staff/units/:unitId/settings', body: SETTINGS },
  {
    method: 'POST',
    path: '/staff/units/:unitId/neighborhoods',
    body: { name: 'Centro', feeCents: 300, cityIbgeCode: '4106902' },
  },
  {
    method: 'PATCH',
    path: '/staff/units/:unitId/neighborhoods/:neighborhoodId',
    body: { version: 1, name: 'Invadido' },
  },
  { method: 'GET', path: '/staff/units/:unitId/neighborhoods/official' },
  { method: 'PUT', path: '/staff/units/:unitId/neighborhoods/order', body: { ids: [newId()] } },
  { method: 'POST', path: '/staff/units/:unitId/pix-preview', body: { amountCents: 100 } },
  { method: 'GET', path: '/staff/units/:unitId/orders' },
] as const;

type App = ReturnType<typeof authApp>;

const call = (app: App, cookie: string, endpoint: (typeof BY_ID)[number], unitId: string) =>
  app.request(endpoint.path.replace(':unitId', unitId).replace(':neighborhoodId', newId()), {
    method: endpoint.method,
    cookie,
    ...('body' in endpoint ? { body: endpoint.body } : {}),
  });

async function answer(res: Response) {
  return { status: res.status, code: res.ok ? undefined : await errorCode(res) };
}

const NOT_FOUND = { status: 404, code: 'not_found' };

const listIds = async (app: App, cookie: string) => {
  const res = await app.request('/staff/units', { cookie });
  const { items } = (await res.json()) as { items: { id: string }[] };
  return items.map((unit) => unit.id);
};

it('a tabela cobre todo endpoint com :unitId', () => {
  authApp();
  const registered = registeredRoutes
    .filter((r) => r.path.includes(':unitId'))
    .map((r) => `${r.method.toUpperCase()} ${r.path}`);
  expect(BY_ID.map((e) => `${e.method} ${e.path}`).sort()).toEqual(registered.sort());
});

describe('U5. outro tenant', () => {
  // Uma unidade pausada, para o open também ter o que mudar se passasse.
  it.each([false, true])(
    'o dono de B recebe 404 em tudo, e a unidade de A (pausada: %s) não muda',
    async (paused) => {
      const app = authApp();
      const a = await tenantWithUnit();
      await openAllWeek(a.tenantId, a.unitId);
      if (paused) {
        const ownerA = await signInMember(app, a.tenantId, 'owner');
        await call(app, ownerA, BY_ID[3], a.unitId);
      }
      const b = await tenantWithUnit('Unidade de B');
      const cookie = await signInMember(app, b.tenantId, 'owner');
      const before = await unitRow(a.tenantId, a.unitId);
      const events = await eventsOf(a.unitId);

      for (const endpoint of BY_ID) {
        await expect(answer(await call(app, cookie, endpoint, a.unitId))).resolves.toEqual(
          NOT_FOUND,
        );
      }

      await expect(unitRow(a.tenantId, a.unitId)).resolves.toEqual(before);
      await expect(eventsOf(a.unitId)).resolves.toEqual(events);
      await expect(listIds(app, cookie)).resolves.toEqual([b.unitId]);
    },
  );

  it('a resposta é igual à de uma unidade que não existe', async () => {
    const app = authApp();
    const a = await tenantWithUnit();
    const b = await tenantWithUnit();
    const cookie = await signInMember(app, b.tenantId, 'owner');
    const body = async (unitId: string) => {
      const res = await app.request(`/staff/units/${unitId}`, {
        cookie,
        headers: { 'x-request-id': 'igual' },
      });
      return { status: res.status, body: await res.text() };
    };

    await expect(body(a.unitId)).resolves.toEqual(await body(newId()));
  });
});

describe('Z3. escopo de unidade no mesmo tenant', () => {
  async function twoUnits() {
    const { tenantId, unitId: inScope } = await tenantWithUnit('U1');
    return { tenantId, inScope, outOfScope: await createUnitRaw(tenantId, 'U2') };
  }

  // O atendente não tem units.update (receberia 403 nas gravações): o gerente cobre esses endpoints.
  const ATTENDANT_ENDPOINTS = BY_ID.filter(
    (e) => e.method === 'GET' || /\/(open|close)$/.test(e.path),
  );
  it.each([
    ['attendant', ATTENDANT_ENDPOINTS],
    ['manager', [...BY_ID]],
  ] as const)('%s com escopo em U1 recebe 404 em U2 e não a vê', async (role, endpoints) => {
    const app = authApp();
    const { tenantId, inScope, outOfScope } = await twoUnits();
    const cookie = await signInMember(app, tenantId, role, [inScope]);
    const before = await unitRow(tenantId, outOfScope);

    for (const endpoint of endpoints) {
      await expect(answer(await call(app, cookie, endpoint, outOfScope))).resolves.toEqual(
        NOT_FOUND,
      );
    }

    await expect(unitRow(tenantId, outOfScope)).resolves.toEqual(before);
    await expect(eventsOf(outOfScope)).resolves.toEqual([]);
    await expect(listIds(app, cookie)).resolves.toEqual([inScope]);
    // O mesmo papel alcança a unidade do escopo.
    expect((await call(app, cookie, BY_ID[0], inScope)).status).toBe(200);
  });

  it('version antiga fora do escopo → 404, e não 409', async () => {
    const app = authApp();
    const { tenantId, outOfScope } = await twoUnits();
    const cookie = await signInMember(app, tenantId, 'manager');

    const res = await app.request(`/staff/units/${outOfScope}`, {
      method: 'PATCH',
      cookie,
      body: { version: 99, name: 'Nova' },
    });

    await expect(answer(res)).resolves.toEqual(NOT_FOUND);
  });

  it('sem nenhuma unidade no escopo, a lista é vazia', async () => {
    const app = authApp();
    const { tenantId } = await twoUnits();
    const cookie = await signInMember(app, tenantId, 'attendant');
    await expect(listIds(app, cookie)).resolves.toEqual([]);
  });
});
