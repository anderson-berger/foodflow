// Isolamento por tenant no admin do catálogo (spec 000, seção 15: Z3; seção 17, passo 6).
import { StaffPizzaCatalog } from '@foodflow/contracts';
import { describe, expect, it, vi } from 'vitest';
import { authApp, errorCode } from '../../../platform/auth/__tests__/helpers.js';
import { registeredRoutes } from '../../../platform/http/route.js';
import { newId } from '../../../platform/ids.js';
import { fullCatalogOf, staffSetup } from './fixtures.js';

// Cada login roda o scrypt de verdade, que é lento de propósito.
vi.setConfig({ testTimeout: 30_000 });

/** Todo endpoint com :id. Rota nova sem entrada aqui faz o primeiro teste falhar. */
const BY_ID: {
  method: 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  path: string;
  /** O registro do catálogo que o :id aponta. */
  target: (catalog: StaffPizzaCatalog) => { id: string };
  body: object;
}[] = [
  {
    method: 'PATCH',
    path: '/staff/pizza/sizes/:sizeId',
    target: (catalog) => catalog.sizes[0]!,
    body: { version: 1, name: 'Invadido' },
  },
  {
    method: 'PATCH',
    path: '/staff/pizza/tiers/:tierId',
    target: (catalog) => catalog.tiers[0]!,
    body: { version: 1, name: 'Invadida', prices: [] },
  },
  {
    method: 'PATCH',
    path: '/staff/pizza/flavors/:flavorId',
    target: (catalog) => catalog.flavors[0]!,
    body: { version: 1, name: 'Invadido' },
  },
  {
    // O 404 vem da checagem do sabor, antes de qualquer leitura do storage.
    method: 'PUT',
    path: '/staff/pizza/flavors/:flavorId/photo',
    target: (catalog) => catalog.flavors[0]!,
    body: { key: 't/x/incoming/y.webp' },
  },
  {
    method: 'DELETE',
    path: '/staff/pizza/flavors/:flavorId/photo',
    target: (catalog) => catalog.flavors[0]!,
    body: {},
  },
  {
    method: 'PATCH',
    path: '/staff/pizza/option-groups/:groupId',
    target: (catalog) => catalog.optionGroups[0]!,
    body: { version: 1, name: 'Invadido' },
  },
  {
    method: 'POST',
    path: '/staff/pizza/option-groups/:groupId/items',
    target: (catalog) => catalog.optionGroups[0]!,
    body: { name: 'Intrusa', prices: [] },
  },
  {
    method: 'PATCH',
    path: '/staff/pizza/option-items/:itemId',
    target: (catalog) => catalog.optionGroups[0]!.items[0]!,
    body: { version: 1, name: 'Invadida', active: true, prices: [] },
  },
];

const urlOf = (path: string, id: string) => path.replace(/:\w+/, id);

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

  it.each(BY_ID)(
    '$method $path com id de B → 404, como um id que não existe, e B não muda',
    async ({ method, path, target, body }) => {
      const a = await staffSetup();
      const b = await staffSetup();
      const before = await fullCatalogOf(b.tenantId);
      const answer = async (id: string) => {
        const res = await a.send(method, urlOf(path, id), body);
        return { status: res.status, code: await errorCode(res) };
      };

      const foreign = await answer(target(before).id);

      expect(foreign).toEqual({ status: 404, code: 'not_found' });
      await expect(answer(newId())).resolves.toEqual(foreign);
      await expect(fullCatalogOf(b.tenantId)).resolves.toEqual(before);
    },
  );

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
