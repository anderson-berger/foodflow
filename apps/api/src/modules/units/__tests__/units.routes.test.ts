// HTTP de Unidades (spec 000, seção 15: U2 e Z2).
import { ROLE_PERMISSIONS, ROLES, Unit, type Permission } from '@foodflow/contracts';
import { describe, expect, it, vi } from 'vitest';
import { authApp, errorCode } from '../../../platform/auth/__tests__/helpers.js';
import { registeredRoutes } from '../../../platform/http/route.js';
import { OPERATION_SUFFIXES, openAllWeek, signInMember, tenantWithUnit } from './fixtures.js';

// Cada login roda o scrypt de verdade, que é lento de propósito.
vi.setConfig({ testTimeout: 30_000 });

interface Endpoint {
  method: 'GET' | 'POST' | 'PATCH';
  path: string;
  /** A permissão da tabela 10.3; a matriz esperada sai dela e de ROLE_PERMISSIONS. */
  permission: Permission;
  success: number;
  body?: unknown;
}

const ENDPOINTS: Endpoint[] = [
  { method: 'GET', path: '/staff/units', permission: 'units.read', success: 200 },
  {
    method: 'POST',
    path: '/staff/units',
    permission: 'units.create',
    success: 201,
    body: { name: 'Filial' },
  },
  { method: 'GET', path: '/staff/units/:unitId', permission: 'units.read', success: 200 },
  {
    method: 'PATCH',
    path: '/staff/units/:unitId',
    permission: 'units.update',
    success: 200,
    body: { version: 1, name: 'Nova' },
  },
  {
    method: 'POST',
    path: '/staff/units/:unitId/open',
    permission: 'units.toggle_open',
    success: 200,
  },
  {
    method: 'POST',
    path: '/staff/units/:unitId/close',
    permission: 'units.toggle_open',
    success: 200,
  },
];

const ADDRESS = {
  postalCode: '01310-100',
  street: 'Avenida Paulista',
  number: '1000',
  complement: 'Sala 2',
  district: 'Bela Vista',
  city: 'São Paulo',
  state: 'SP',
  cityIbgeCode: '3550308',
  location: { lat: -23.561414, lng: -46.655881 },
};

async function ownerSetup() {
  const app = authApp();
  const { tenantId, unitId } = await tenantWithUnit();
  const cookie = await signInMember(app, tenantId, 'owner');
  const send = (method: Endpoint['method'], path: string, body?: unknown) =>
    app.request(path, { method, cookie, ...(body === undefined ? {} : { body }) });
  return { tenantId, unitId, send };
}

describe('Z2. matriz papel × endpoint', () => {
  it('a matriz cobre todas as rotas de Unidades', () => {
    authApp();
    const registered = registeredRoutes
      .filter((r) => r.path.startsWith('/staff/units'))
      .filter((r) => !OPERATION_SUFFIXES.some((suffix) => r.path.endsWith(suffix)))
      // As rotas de pedidos são do módulo de pedidos, cobertas pela matriz B6.
      .filter((r) => !r.path.endsWith('/orders'))
      .map((r) => `${r.method.toUpperCase()} ${r.path}`);
    expect(ENDPOINTS.map((e) => `${e.method} ${e.path}`).sort()).toEqual(registered.sort());
  });

  it.each(ROLES)('%s', async (role) => {
    const app = authApp();
    const { tenantId, unitId } = await tenantWithUnit();
    // Em turno, para o close (pausar) ter o que fazer: o que se confere aqui é a permissão.
    await openAllWeek(tenantId, unitId);
    // No escopo da unidade: aqui o que decide é só a permissão.
    const cookie = await signInMember(app, tenantId, role, role === 'owner' ? [] : [unitId]);

    for (const { method, path, permission, success, body } of ENDPOINTS) {
      const res = await app.request(path.replace(':unitId', unitId), {
        method,
        cookie,
        ...(body === undefined ? {} : { body }),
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

describe('respostas', () => {
  it('PATCH → 200 com a unidade no formato do contrato (U1)', async () => {
    const { unitId, send } = await ownerSetup();
    const res = await send('PATCH', `/staff/units/${unitId}`, {
      version: 1,
      name: '  Filial  ',
      phone: ' 11987654321 ',
    });

    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    const body = await res.json();
    // strict: nenhum campo além do contrato (ex.: tenantId).
    expect(Unit.strict().parse(body)).toMatchObject({
      name: 'Filial',
      phone: '11987654321',
      addressLine: null,
      isOpen: false,
      status: {
        open: false,
        paused: false,
        closesAt: null,
        opensAt: null,
        timeZone: 'America/Sao_Paulo',
      },
      pausedUntil: null,
      version: 2,
    });
  });

  it('PATCH com address grava os campos e monta o addressLine; null limpa tudo', async () => {
    const { unitId, send } = await ownerSetup();

    const saved = await send('PATCH', `/staff/units/${unitId}`, { version: 1, address: ADDRESS });
    expect(saved.status).toBe(200);
    expect(Unit.strict().parse(await saved.json())).toMatchObject({
      addressLine: 'Avenida Paulista, 1000 – Sala 2 – Bela Vista, São Paulo/SP',
      address: { ...ADDRESS, postalCode: '01310100' },
      version: 2,
    });

    // Outro campo não mexe no endereço.
    const renamed = await send('PATCH', `/staff/units/${unitId}`, { version: 2, name: 'Filial' });
    expect(await renamed.json()).toMatchObject({ address: { street: 'Avenida Paulista' } });

    const cleared = await send('PATCH', `/staff/units/${unitId}`, { version: 3, address: null });
    expect(await cleared.json()).toMatchObject({ address: null, addressLine: null });
  });

  it('name com dois emojis é aceito pelo contrato e pelo banco', async () => {
    const { unitId, send } = await ownerSetup();
    const res = await send('PATCH', `/staff/units/${unitId}`, { version: 1, name: '🍕🍔' });
    expect(res.status).toBe(200);
  });

  it('GET lista → { items }, e PATCH com version antiga → 409', async () => {
    const { unitId, send } = await ownerSetup();

    const list = await send('GET', '/staff/units');
    expect(await list.json()).toMatchObject({ items: [{ id: unitId, name: 'Matriz' }] });

    const patch = () => send('PATCH', `/staff/units/${unitId}`, { version: 1, name: 'Nova' });
    expect((await patch()).status).toBe(200);
    const conflict = await patch();
    expect(conflict.status).toBe(409);
    expect(await errorCode(conflict)).toBe('version_conflict');
  });
});

describe('U2. entrada inválida → 400 apontando o campo', () => {
  it.each<[string, 'PATCH', unknown, string]>([
    ['name com 1 caractere', 'PATCH', { version: 1, name: 'A' }, 'name'],
    ['name só com espaços', 'PATCH', { version: 1, name: '     ' }, 'name'],
    ['name com um só emoji', 'PATCH', { version: 1, name: '🍕' }, 'name'],
    ['telefone com hífen', 'PATCH', { version: 1, phone: '12-3456' }, 'phone'],
    [
      'rua longa',
      'PATCH',
      { version: 1, address: { ...ADDRESS, street: 'x'.repeat(121) } },
      'address.street',
    ],
    [
      'endereço sem número',
      'PATCH',
      { version: 1, address: { ...ADDRESS, number: '' } },
      'address.number',
    ],
    ['sem version', 'PATCH', { name: 'Nova' }, 'version'],
    ['nada para alterar', 'PATCH', { version: 1 }, ''],
    ['só campo desconhecido', 'PATCH', { version: 1, isOpen: true }, ''],
  ])('%s (%s)', async (_name, method, body, field) => {
    const { unitId, send } = await ownerSetup();

    const res = await send(method, `/staff/units/${unitId}`, body);

    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({
      error: { code: 'validation_failed', details: [{ path: field }] },
    });
  });

  it('unitId que não é uuid → 400', async () => {
    const { send } = await ownerSetup();
    const res = await send('GET', '/staff/units/1');
    expect(res.status).toBe(400);
  });
});
