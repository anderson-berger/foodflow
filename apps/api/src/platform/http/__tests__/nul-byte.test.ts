// O Postgres não guarda o byte nulo: a API recusa na entrada, em vez de responder 500.
import { describe, expect, it, vi } from 'vitest';
import { createTenant } from '../../../../test/factories.js';
import { addMembership } from '../../../../test/factories.js';
import { authApp, createLogin } from '../../auth/__tests__/helpers.js';

// Cada login roda o scrypt de verdade, que é lento de propósito.
vi.setConfig({ testTimeout: 30_000 });

async function owner() {
  const app = authApp();
  const tenantId = (await createTenant()).id;
  const account = await createLogin();
  await addMembership(tenantId, account.id, 'owner');
  const cookie = await app.signIn(account.email);
  return (path: string, body: unknown) => app.request(path, { method: 'POST', cookie, body });
}

const BAD = 'Ab\u0000c';
const GRID = '01a227dd-5ac1-7f50-8e7d-ff8cacfb1150';

describe('byte nulo no body', () => {
  it.each([
    ['/staff/units', { name: BAD }, 'name'],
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

    expect((await post('/staff/units', { name: 'Matriz', [BAD]: 1 })).status).toBe(400);
  });

  it('o texto "\\u0000" escrito por extenso passa', async () => {
    const post = await owner();

    expect((await post('/staff/units', { name: 'Ab\\u0000c' })).status).toBe(201);
  });
});
