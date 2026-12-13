// Matriz papel × rota e isolamento do funcionamento da unidade (spec 005, 13.3: O15, O9a, I1, R1).
import { ROLE_PERMISSIONS, ROLES, type Permission } from '@foodflow/contracts';
import { describe, expect, it, vi } from 'vitest';
import { createUnitRaw } from '../../../../test/factories.js';
import { authApp, errorCode } from '../../../platform/auth/__tests__/helpers.js';
import { registeredRoutes } from '../../../platform/http/route.js';
import { newId } from '../../../platform/ids.js';
import { OPERATION_SUFFIXES, signInMember, tenantWithUnit } from './fixtures.js';

/** O IBGE de mentira: a lista de municípios do PR, para a cidade de um bairro novo. */
const cityFetch = (() =>
  Promise.resolve(Response.json([{ id: 4106902, nome: 'Curitiba' }]))) as unknown as typeof fetch;

// Cada login roda o scrypt de verdade, que é lento de propósito.
vi.setConfig({ testTimeout: 60_000 });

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

interface Endpoint {
  method: 'GET' | 'POST' | 'PUT' | 'PATCH';
  path: string;
  permission: Permission;
  success: number;
  body?: unknown;
}

const BASE = '/staff/units/:unitId';

const ENDPOINTS: Endpoint[] = [
  { method: 'GET', path: `${BASE}/operation`, permission: 'units.read', success: 200 },
  {
    method: 'PUT',
    path: `${BASE}/shifts`,
    permission: 'units.update',
    success: 200,
    body: { shifts: [] },
  },
  {
    method: 'PUT',
    path: `${BASE}/settings`,
    permission: 'units.update',
    success: 200,
    body: SETTINGS,
  },
  { method: 'GET', path: `${BASE}/neighborhoods/official`, permission: 'units.read', success: 200 },
  {
    method: 'PATCH',
    path: `${BASE}/neighborhoods/:neighborhoodId`,
    permission: 'units.update',
    success: 200,
    body: { version: 1, name: 'Centro Velho' },
  },
  // Até aqui, a unidade tem só o bairro criado antes; o POST fica por último para não mudar a ordem.
  {
    method: 'PUT',
    path: `${BASE}/neighborhoods/order`,
    permission: 'units.update',
    success: 200,
    body: { ids: [':neighborhoodId'] },
  },
  {
    method: 'POST',
    path: `${BASE}/neighborhoods`,
    permission: 'units.update',
    success: 201,
    body: { name: 'Vila', feeCents: 300, cityIbgeCode: '4106902' },
  },
  {
    method: 'POST',
    path: `${BASE}/pix-preview`,
    permission: 'units.update',
    success: 422, // sem chave gravada: passou na permissão e no escopo, parou na regra
    body: { amountCents: 100 },
  },
];

type App = ReturnType<typeof authApp>;

const url = (path: string, unitId: string, neighborhoodId: string) =>
  path.replace(':unitId', unitId).replace(':neighborhoodId', neighborhoodId);

const bodyOf = (body: unknown, neighborhoodId: string) =>
  body === undefined
    ? {}
    : {
        body: JSON.parse(
          JSON.stringify(body).replace(':neighborhoodId', neighborhoodId),
        ) as unknown,
      };

/** Cria o bairro que o PATCH e o order usam, pelo dono, e devolve o id. */
async function neighborhoodOf(app: App, ownerCookie: string, unitId: string): Promise<string> {
  const res = await app.request(`/staff/units/${unitId}/neighborhoods`, {
    method: 'POST',
    cookie: ownerCookie,
    body: { name: 'Centro', feeCents: 300, cityIbgeCode: '4106902' },
  });
  return ((await res.json()) as { id: string }).id;
}

describe('O15. matriz papel × rota do funcionamento', () => {
  it('a matriz cobre todas as rotas de /staff/units que não são as de Unidades', () => {
    authApp({ fetch: cityFetch });
    const registered = registeredRoutes
      .filter((r) => r.path.startsWith('/staff/units'))
      .filter((r) => OPERATION_SUFFIXES.some((suffix) => r.path.endsWith(suffix)))
      .map((r) => `${r.method.toUpperCase()} ${r.path}`);
    expect(ENDPOINTS.map((e) => `${e.method} ${e.path}`).sort()).toEqual(registered.sort());
  });

  it.each(ROLES)('%s', async (role) => {
    const app = authApp({ fetch: cityFetch });
    const { tenantId, unitId } = await tenantWithUnit();
    const owner = await signInMember(app, tenantId, 'owner');
    const neighborhoodId = await neighborhoodOf(app, owner, unitId);
    const cookie = role === 'owner' ? owner : await signInMember(app, tenantId, role, [unitId]);

    for (const { method, path, permission, success, body } of ENDPOINTS) {
      const res = await app.request(url(path, unitId, neighborhoodId), {
        method,
        cookie,
        ...bodyOf(body, neighborhoodId),
      });
      const allowed = ROLE_PERMISSIONS[role].includes(permission);
      const endpoint = `${method} ${path}`;
      expect({ endpoint, status: res.status }).toEqual({
        endpoint,
        status: allowed ? success : 403,
      });
    }
  });
});

describe('O9a. atendente fora do escopo', () => {
  it('GET /operation de uma unidade que não é a dele → 404', async () => {
    const app = authApp({ fetch: cityFetch });
    const { tenantId, unitId } = await tenantWithUnit('U1');
    const other = await createUnitRaw(tenantId, 'U2');
    const cookie = await signInMember(app, tenantId, 'attendant', [unitId]);

    const own = await app.request(`/staff/units/${unitId}/operation`, { cookie });
    expect(own.status).toBe(200);
    const res = await app.request(`/staff/units/${other}/operation`, { cookie });
    expect(res.status).toBe(404);
    expect(await errorCode(res)).toBe('not_found');
  });
});

describe('I1. isolamento', () => {
  it('unidade de outro tenant, em cada rota → 404', async () => {
    const app = authApp({ fetch: cityFetch });
    const a = await tenantWithUnit();
    const b = await tenantWithUnit();
    const ownerA = await signInMember(app, a.tenantId, 'owner');
    const neighborhoodA = await neighborhoodOf(app, ownerA, a.unitId);
    const ownerB = await signInMember(app, b.tenantId, 'owner');

    for (const { method, path, body } of ENDPOINTS) {
      const res = await app.request(url(path, a.unitId, neighborhoodA), {
        method,
        cookie: ownerB,
        ...bodyOf(body, neighborhoodA),
      });
      expect({ path, status: res.status }).toEqual({ path, status: 404 });
    }
  });

  it('bairro de outra unidade na URL → 404, e o bairro não muda', async () => {
    const app = authApp({ fetch: cityFetch });
    const { tenantId, unitId } = await tenantWithUnit('U1');
    const other = await createUnitRaw(tenantId, 'U2');
    const owner = await signInMember(app, tenantId, 'owner');
    const neighborhoodId = await neighborhoodOf(app, owner, unitId);

    const res = await app.request(`/staff/units/${other}/neighborhoods/${neighborhoodId}`, {
      method: 'PATCH',
      cookie: owner,
      body: { version: 1, name: 'Invadido' },
    });
    expect(res.status).toBe(404);

    const list = await app.request(`/staff/units/${unitId}/operation`, { cookie: owner });
    const { neighborhoods } = (await list.json()) as { neighborhoods: { name: string }[] };
    expect(neighborhoods.map((n) => n.name)).toEqual(['Centro']);

    // Id de bairro que não existe, na unidade certa.
    const missing = await app.request(`/staff/units/${unitId}/neighborhoods/${newId()}`, {
      method: 'PATCH',
      cookie: owner,
      body: { version: 1, name: 'Nada' },
    });
    expect(missing.status).toBe(404);
  });
});

describe('R1. sem cookie', () => {
  it('cada rota → 401', async () => {
    const app = authApp({ fetch: cityFetch });
    const { unitId } = await tenantWithUnit();
    for (const { method, path, body } of ENDPOINTS) {
      const res = await app.request(url(path, unitId, newId()), {
        method,
        ...bodyOf(body, newId()),
      });
      expect({ path, status: res.status }).toEqual({ path, status: 401 });
    }
  });
});
