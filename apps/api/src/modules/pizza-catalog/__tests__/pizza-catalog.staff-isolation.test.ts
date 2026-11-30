// Isolamento por tenant no admin do catálogo (spec 000, seção 15: Z3; seção 17, passo 6).
import { StaffPizzaCatalog } from '@foodflow/contracts';
import { describe, expect, it, vi } from 'vitest';
import { authApp } from '../../../platform/auth/__tests__/helpers.js';
import { registeredRoutes } from '../../../platform/http/route.js';
import { staffSetup } from './fixtures.js';

// Cada login roda o scrypt de verdade, que é lento de propósito.
vi.setConfig({ testTimeout: 30_000 });

/** Todo endpoint com :id. Rota nova sem entrada aqui faz o primeiro teste falhar. */
const BY_ID: { method: 'POST' | 'PATCH'; path: string }[] = [];

it('a tabela cobre todo endpoint com :id de /staff/pizza', () => {
  authApp();
  const registered = registeredRoutes
    .filter((r) => r.path.startsWith('/staff/pizza') && r.path.includes(':'))
    .map((r) => `${r.method.toUpperCase()} ${r.path}`);
  expect(BY_ID.map((e) => `${e.method} ${e.path}`).sort()).toEqual(registered.sort());
});

type Send = Awaited<ReturnType<typeof staffSetup>>['send'];

const catalogOfStaff = async (send: Send) =>
  StaffPizzaCatalog.parse(await (await send('GET', '/staff/pizza/catalog')).json());

/** Todo id que aparece no catálogo, o das referências também. */
function idsOf({ sizes, tiers, flavors, optionGroups }: StaffPizzaCatalog): string[] {
  const items = optionGroups.flatMap((group) => group.items);
  return [
    ...[...sizes, ...tiers, ...flavors, ...optionGroups, ...items].map((entity) => entity.id),
    ...flavors.map((flavor) => flavor.tierId),
    ...items.map((item) => item.groupId),
    ...[...tiers, ...items].flatMap((entity) => entity.prices.map((price) => price.sizeId)),
  ];
}

describe('outro tenant', () => {
  it('o catálogo de A não traz nenhum id de B', async () => {
    const a = await staffSetup();
    const b = await staffSetup();

    const idsA = new Set(idsOf(await catalogOfStaff(a.send)));
    const idsB = idsOf(await catalogOfStaff(b.send));

    expect(idsB.length).toBeGreaterThan(0);
    expect(idsB.filter((id) => idsA.has(id))).toEqual([]);
  });

  it('o PUT de A não muda as configurações de B', async () => {
    const a = await staffSetup();
    const b = await staffSetup();
    const settingsOfB = async () => (await b.send('GET', '/staff/pizza/settings')).json();
    const before = await settingsOfB();

    const res = await a.send('PUT', '/staff/pizza/settings', {
      version: 0,
      pricingRule: 'average',
      fractionOptionPricing: 'proportional',
      allowMixedCategories: false,
    });

    expect(res.status).toBe(200);
    await expect(settingsOfB()).resolves.toEqual(before);
  });
});
