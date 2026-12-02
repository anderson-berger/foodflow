// Esgotado e destaque na pizza (spec 004, D7 e D9; tarefa 004/T06a).
// O esgotado é gravado direto no banco: a rota é da T06b.
import { describe, expect, it, vi } from 'vitest';
import { withTenant } from '../../../platform/db/with-tenant.js';
import { DEMO_PIZZA_SEED } from '../index.js';
import { catalogOf, errorOf, fullCatalogOf, orderOf, postQuote, staffSetup } from './fixtures.js';

// Cada login roda o scrypt de verdade, que é lento de propósito.
vi.setConfig({ testTimeout: 30_000 });

const HOUR = 3_600_000;

type Setup = Awaited<ReturnType<typeof staffSetup>>;

const soldOutFlavor = ({ tenantId }: Setup, name: string, soldOutUntil: Date | null) =>
  withTenant({ tenantId, accountId: null }, (tx) =>
    tx
      .updateTable('pizzaFlavors')
      .set({ soldOut: true, soldOutUntil })
      .where('tenantId', '=', tenantId)
      .where('name', '=', name)
      .execute(),
  );

const soldOutItem = ({ tenantId }: Setup, name: string) =>
  withTenant({ tenantId, accountId: null }, (tx) =>
    tx
      .updateTable('optionItems')
      .set({ soldOut: true, soldOutUntil: null })
      .where('tenantId', '=', tenantId)
      .where('name', '=', name)
      .execute(),
  );

const named = <T extends { name: string }>(list: T[], name: string): T => {
  const found = list.find((entry) => entry.name === name);
  if (!found) throw new Error(`catalog without "${name}"`);
  return found;
};

describe('esgotado e destaque na pizza', () => {
  it('D1: sabor com until no futuro, no passado e nulo', async () => {
    const base = await staffSetup();
    const future = new Date(Date.now() + HOUR);
    await soldOutFlavor(base, 'Calabresa', future);
    await soldOutFlavor(base, 'Margherita', new Date(Date.now() - HOUR));
    await soldOutFlavor(base, 'Portuguesa', null);

    const pub = (await catalogOf(base.host)).flavors;
    const staff = (await fullCatalogOf(base.tenantId)).flavors;

    expect(named(pub, 'Calabresa').soldOut).toBe(true);
    expect(named(pub, 'Margherita').soldOut).toBe(false);
    expect(named(pub, 'Portuguesa').soldOut).toBe(true);
    expect(named(staff, 'Calabresa').availability).toEqual({
      soldOut: true,
      until: future.toISOString(),
    });
    expect(named(staff, 'Margherita').availability).toEqual({ soldOut: false, until: null });
    expect(named(staff, 'Portuguesa').availability).toEqual({ soldOut: true, until: null });
  });

  it('D2: opção esgotada', async () => {
    const base = await staffSetup();
    await soldOutItem(base, 'Bacon');

    const pub = (await catalogOf(base.host)).optionGroups.flatMap((g) => g.items);
    const staff = (await fullCatalogOf(base.tenantId)).optionGroups.flatMap((g) => g.items);

    expect(named(pub, 'Bacon').soldOut).toBe(true);
    expect(named(pub, 'Cheddar').soldOut).toBe(false);
    expect(named(staff, 'Bacon').availability).toEqual({ soldOut: true, until: null });
  });

  it('D3: cotar com o sabor esgotado pela rota pública', async () => {
    const base = await staffSetup();
    const order = orderOf(await catalogOf(base.host));
    await soldOutFlavor(base, 'Calabresa', null);

    const res = await postQuote(base.host, order);

    expect(res.status).toBe(422);
    expect((await errorOf(res)).code).toBe('flavor_sold_out');
  });

  it('D4: PATCH com featured true', async () => {
    const base = await staffSetup();
    const flavor = named((await fullCatalogOf(base.tenantId)).flavors, 'Margherita');
    expect(flavor.featured).toBe(false);

    const res = await base.send('PATCH', `/staff/pizza/flavors/${flavor.id}`, {
      version: flavor.version,
      featured: true,
    });

    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ featured: true, version: flavor.version + 1 });
    expect(named((await catalogOf(base.host)).flavors, 'Margherita').featured).toBe(true);
  });

  it('D5: POST de sabor sem featured', async () => {
    const base = await staffSetup();
    const tierId = (await fullCatalogOf(base.tenantId)).tiers[0]!.id;

    const res = await base.send('POST', '/staff/pizza/flavors', {
      name: 'Pepperoni',
      category: 'savory',
      tierId,
    });

    expect(res.status).toBe(201);
    expect(await res.json()).toMatchObject({
      featured: false,
      availability: { soldOut: false, until: null },
    });
  });

  it('D6: no DEMO_PIZZA_SEED só a Calabresa é destaque', async () => {
    const base = await staffSetup();

    const featured = (await catalogOf(base.host)).flavors.filter((f) => f.featured);

    expect(featured.map((f) => f.name)).toEqual(['Calabresa']);
    expect(DEMO_PIZZA_SEED.flavors.filter((f) => f.featured).map((f) => f.name)).toEqual([
      'Calabresa',
    ]);
  });

  it('D7: a resposta do PATCH de um sabor esgotado traz o availability', async () => {
    const base = await staffSetup();
    const until = new Date(Date.now() + HOUR);
    await soldOutFlavor(base, 'Calabresa', until);
    const flavor = named((await fullCatalogOf(base.tenantId)).flavors, 'Calabresa');

    const res = await base.send('PATCH', `/staff/pizza/flavors/${flavor.id}`, {
      version: flavor.version,
      name: 'Calabresa 2',
    });

    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({
      name: 'Calabresa 2',
      availability: { soldOut: true, until: until.toISOString() },
    });
  });
});
