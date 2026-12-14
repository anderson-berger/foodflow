// O Postgres não guarda o byte nulo: a API recusa na entrada, em vez de responder 500.
import { describe, expect, it, vi } from 'vitest';
import { addMembership, createTenant, createUnitRaw } from '../../../../test/factories.js';
import { authApp, createLogin } from '../../auth/__tests__/helpers.js';

/** O IBGE de mentira: a lista de municípios do PR, para a cidade de um bairro novo. */
const cityFetch = (() =>
  Promise.resolve(Response.json([{ id: 4106902, nome: 'Curitiba' }]))) as unknown as typeof fetch;

// Cada login roda o scrypt de verdade, que é lento de propósito.
vi.setConfig({ testTimeout: 30_000 });

async function owner() {
  const app = authApp({ fetch: cityFetch });
  const tenantId = (await createTenant()).id;
  const account = await createLogin();
  await addMembership(tenantId, account.id, 'owner');
  const unitId = await createUnitRaw(tenantId);
  const cookie = await app.signIn(account.email);
  // ':unitId' vira a unidade do tenant.
  return (path: string, body: unknown) =>
    app.request(path.replace(':unitId', unitId), { method: 'POST', cookie, body });
}

const BAD = 'Ab\u0000c';
const GRID = '01a227dd-5ac1-7f50-8e7d-ff8cacfb1150';

describe('byte nulo no body', () => {
  it.each([
    [
      '/staff/units/:unitId/neighborhoods',
      { name: BAD, feeCents: 500, cityIbgeCode: '4106902' },
      'name',
    ],
    ['/staff/menu/sizes', { gridId: GRID, name: BAD, maxParts: 1 }, 'name'],
    [
      '/staff/menu/tiers',
      { gridId: GRID, name: 'Ok', prices: [{ sizeId: BAD, priceCents: 1 }] },
      'prices.0.sizeId',
    ],
  ])('%s → 400, apontando o campo', async (path, body, field) => {
    const post = await owner();

    const res = await post(path, body);

    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({
      error: { code: 'validation_failed', details: [{ path: field, issue: 'nul_byte' }] },
    });
  });

  it('também numa chave', async () => {
    const post = await owner();

    const body = { name: 'Centro', feeCents: 500, cityIbgeCode: '4106902', [BAD]: 1 };
    expect((await post('/staff/units/:unitId/neighborhoods', body)).status).toBe(400);
  });

  it('o texto "\\u0000" escrito por extenso passa', async () => {
    const post = await owner();

    const body = { name: 'Ab\\u0000c', feeCents: 500, cityIbgeCode: '4106902' };
    expect((await post('/staff/units/:unitId/neighborhoods', body)).status).toBe(201);
  });
});
