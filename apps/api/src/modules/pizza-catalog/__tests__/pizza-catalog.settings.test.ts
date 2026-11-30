// Configurações da pizzaria no admin (spec 001, seção 4 e 6.2).
import { PizzaSettings, type PutPizzaSettingsInput } from '@foodflow/contracts';
import { describe, expect, it, vi } from 'vitest';
import { errorCode } from '../../../platform/auth/__tests__/helpers.js';
import { catalogOf, staffSetup } from './fixtures.js';

// Cada login roda o scrypt de verdade, que é lento de propósito.
vi.setConfig({ testTimeout: 30_000 });

const settings = (version: number): PutPizzaSettingsInput => ({
  version,
  pricingRule: 'average',
  fractionOptionPricing: 'proportional',
  allowMixedCategories: false,
});

type Send = Awaited<ReturnType<typeof staffSetup>>['send'];

const put = (send: Send, version: number) =>
  send('PUT', '/staff/pizza/settings', settings(version));

async function conflict(res: Response) {
  return { status: res.status, code: await errorCode(res) };
}

const CONFLICT = { status: 409, code: 'version_conflict' };

describe('GET /staff/pizza/settings', () => {
  it('sem linha → padrões, com version 0 e datas null', async () => {
    const { send } = await staffSetup();
    const res = await send('GET', '/staff/pizza/settings');

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      pricingRule: 'highest',
      fractionOptionPricing: 'full',
      allowMixedCategories: true,
      version: 0,
      createdAt: null,
      updatedAt: null,
    });
  });
});

describe('PUT /staff/pizza/settings', () => {
  it('version 0 cria a linha, e a loja passa a ver a regra nova', async () => {
    const { send, host } = await staffSetup();

    const res = await put(send, 0);
    const saved = PizzaSettings.parse(await res.json());

    expect(res.status).toBe(200);
    expect(saved).toMatchObject({ ...settings(0), version: 1 });
    expect(saved.createdAt).not.toBeNull();
    await expect((await send('GET', '/staff/pizza/settings')).json()).resolves.toEqual(saved);
    expect((await catalogOf(host)).settings).toEqual({
      pricingRule: 'average',
      fractionOptionPricing: 'proportional',
      allowMixedCategories: false,
    });
  });

  it('segundo PUT com version 0 → 409', async () => {
    const { send } = await staffSetup();
    await put(send, 0);

    await expect(conflict(await put(send, 0))).resolves.toEqual(CONFLICT);
  });

  it('version 1 → version 2, e de novo com 1 → 409', async () => {
    const { send } = await staffSetup();
    await put(send, 0);

    const res = await put(send, 1);

    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ version: 2 });
    await expect(conflict(await put(send, 1))).resolves.toEqual(CONFLICT);
  });

  it('version 3 sem linha → 409, e nada é gravado', async () => {
    const { send } = await staffSetup();

    await expect(conflict(await put(send, 3))).resolves.toEqual(CONFLICT);
    await expect((await send('GET', '/staff/pizza/settings')).json()).resolves.toMatchObject({
      version: 0,
    });
  });
});
