// Cada função: um sucesso e um erro, com fetch falso.
import type { LoginResult, MeResult, PublicStore, Unit } from '@foodflow/contracts';
import { describe, expect, it } from 'vitest';
import type { ApiClient } from '../src/index.js';
import { apiError, clientReturning, json, noContent } from './fake-fetch.js';

const ID = '01a227dd-5ac1-7f50-8e7d-ff8cacfb1150';

const unit: Unit = {
  id: ID,
  name: 'Matriz',
  phone: null,
  addressLine: null,
  isOpen: false,
  version: 1,
  createdAt: '2026-01-01T12:00:00.000Z',
  updatedAt: '2026-01-01T12:00:00.000Z',
};
const account = { id: ID, email: 'dono@forno-alto.test', name: 'Dono' };
const loginResult: LoginResult = {
  account,
  memberships: [{ tenantId: ID, tenantName: 'Forno Alto', role: 'owner' }],
};
const meResult: MeResult = {
  account,
  memberships: loginResult.memberships,
  activeTenant: null,
  role: null,
  permissions: [],
  unitScope: null,
};
const store: PublicStore = {
  storeName: 'Forno Alto',
  units: [{ id: ID, name: 'Matriz', phone: null, addressLine: null, isOpen: true }],
};

interface Endpoint {
  name: keyof ApiClient;
  call: (api: ApiClient) => Promise<unknown>;
  method: string;
  url: string;
  /** O corpo enviado; ausente no GET. */
  sent?: unknown;
  response: () => Response;
  result: unknown;
  error: [status: number, code: string];
}

const credentials = { email: 'dono@forno-alto.test', password: 'foodflow-dev-123' };

const ENDPOINTS: Endpoint[] = [
  {
    name: 'login',
    call: (api) => api.login(credentials),
    method: 'POST',
    url: '/api/auth/login',
    sent: credentials,
    response: () => json(loginResult),
    result: loginResult,
    error: [401, 'invalid_credentials'],
  },
  {
    name: 'selectTenant',
    call: (api) => api.selectTenant({ tenantId: ID }),
    method: 'POST',
    url: '/api/auth/tenant',
    sent: { tenantId: ID },
    response: noContent,
    result: undefined,
    error: [404, 'not_found'],
  },
  {
    name: 'me',
    call: (api) => api.me(),
    method: 'GET',
    url: '/api/auth/me',
    response: () => json(meResult),
    result: meResult,
    error: [401, 'unauthenticated'],
  },
  {
    name: 'logout',
    call: (api) => api.logout(),
    method: 'POST',
    url: '/api/auth/logout',
    sent: {},
    response: noContent,
    result: undefined,
    error: [403, 'forbidden'],
  },
  {
    name: 'listUnits',
    call: (api) => api.listUnits(),
    method: 'GET',
    url: '/api/staff/units',
    response: () => json({ items: [unit] }),
    result: [unit],
    error: [403, 'tenant_not_selected'],
  },
  {
    name: 'createUnit',
    call: (api) => api.createUnit({ name: 'Matriz' }),
    method: 'POST',
    url: '/api/staff/units',
    sent: { name: 'Matriz' },
    response: () => json(unit, 201),
    result: unit,
    error: [400, 'validation_failed'],
  },
  {
    name: 'getUnit',
    call: (api) => api.getUnit(ID),
    method: 'GET',
    url: `/api/staff/units/${ID}`,
    response: () => json(unit),
    result: unit,
    error: [404, 'not_found'],
  },
  {
    name: 'updateUnit',
    call: (api) => api.updateUnit(ID, { version: 1, phone: null }),
    method: 'PATCH',
    url: `/api/staff/units/${ID}`,
    sent: { version: 1, phone: null },
    response: () => json(unit),
    result: unit,
    error: [409, 'version_conflict'],
  },
  {
    name: 'openUnit',
    call: (api) => api.openUnit(ID),
    method: 'POST',
    url: `/api/staff/units/${ID}/open`,
    sent: {},
    response: () => json(unit),
    result: unit,
    error: [403, 'forbidden'],
  },
  {
    name: 'closeUnit',
    call: (api) => api.closeUnit(ID),
    method: 'POST',
    url: `/api/staff/units/${ID}/close`,
    sent: {},
    response: () => json(unit),
    result: unit,
    error: [404, 'not_found'],
  },
  {
    name: 'getStoreByHost',
    call: (api) => api.getStoreByHost('forno-alto.loja.localhost'),
    method: 'GET',
    url: '/api/public/stores/by-host/forno-alto.loja.localhost',
    response: () => json(store),
    result: store,
    error: [404, 'not_found'],
  },
];

describe('endpoints', () => {
  it('a tabela cobre todas as funções do cliente', () => {
    const { api } = clientReturning(noContent);

    expect(ENDPOINTS.map((e) => e.name).sort()).toEqual(Object.keys(api).sort());
  });

  describe.each(ENDPOINTS)('$name', (endpoint) => {
    it('sucesso: chama o endpoint e devolve a resposta validada', async () => {
      const { api, calls } = clientReturning(endpoint.response);

      await expect(endpoint.call(api)).resolves.toEqual(endpoint.result);

      expect(calls).toHaveLength(1);
      expect(calls[0]!.url).toBe(endpoint.url);
      // toStrictEqual no objeto inteiro: no GET, não há header nem corpo.
      expect(calls[0]!.init).toStrictEqual({
        method: endpoint.method,
        credentials: 'same-origin',
        ...(endpoint.sent === undefined
          ? {}
          : {
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify(endpoint.sent),
            }),
      });
    });

    it('erro da API → ApiError com status, code, details e requestId', async () => {
      const [status, code] = endpoint.error;
      const details = [{ path: 'name', issue: 'too_small' }];
      const { api } = clientReturning(() => apiError(status, code, details));

      await expect(endpoint.call(api)).rejects.toMatchObject({
        name: 'ApiError',
        status,
        code,
        details,
        requestId: 'req-1',
        message: `mensagem de ${code}`,
      });
    });
  });
});
