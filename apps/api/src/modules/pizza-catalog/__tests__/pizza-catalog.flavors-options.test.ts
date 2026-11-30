// Sabores, grupos e opções no admin (spec 001, 6.2 e 6.3).
import { OptionGroup, OptionItem, PizzaFlavor, PizzaSize } from '@foodflow/contracts';
import { describe, expect, it, vi } from 'vitest';
import { withTenant, type TenantTx } from '../../../platform/db/with-tenant.js';
import { newId } from '../../../platform/ids.js';
import { insertPizzaCatalog, type PizzaCatalogRows } from '../pizza-catalog.repository.js';
import {
  catalogOf,
  errorOf,
  fullCatalogOf,
  orderOf,
  postQuote,
  pricesFor,
  staffSetup,
} from './fixtures.js';

// Cada login roda o scrypt de verdade, que é lento de propósito.
vi.setConfig({ testTimeout: 30_000 });

type Setup = Awaited<ReturnType<typeof staffSetup>>;

function named<T extends { name: string }>(list: T[], name: string): T {
  const found = list.find((entry) => entry.name === name);
  if (!found) throw new Error(`catalog without "${name}"`);
  return found;
}

async function setup() {
  const base = await staffSetup();
  const catalog = await fullCatalogOf(base.tenantId);
  const items = catalog.optionGroups.flatMap((group) => group.items);
  return { ...base, catalog, items };
}

const inTenant = <T>({ tenantId }: { tenantId: string }, run: (tx: TenantTx) => Promise<T>) =>
  withTenant({ tenantId, accountId: null }, run);

/** A resposta de erro sem a mensagem, que não importa aqui. */
async function failure(res: Response) {
  const { status, code, details } = await errorOf(res);
  return { status, code, ...(details ? { details } : {}) };
}

const incomplete = (...sizes: { id: string }[]) => ({
  status: 422,
  code: 'prices_incomplete',
  details: sizes.map((size) => ({ path: 'sizeId', issue: size.id })),
});

const postFlavor = ({ send }: Setup, body: object) => send('POST', '/staff/pizza/flavors', body);

const patchFlavor = ({ send }: Setup, id: string, body: object) =>
  send('PATCH', `/staff/pizza/flavors/${id}`, body);

const patchItem = ({ send }: Setup, id: string, body: object) =>
  send('PATCH', `/staff/pizza/option-items/${id}`, body);

const postItem = ({ send }: Setup, groupId: string, prices: unknown) =>
  send('POST', `/staff/pizza/option-groups/${groupId}/items`, { name: 'Cebola', prices });

/** Cria um tamanho e o ativa, com preço em todas as faixas e nas opções ativas. */
async function activateNewSize(base: Awaited<ReturnType<typeof setup>>) {
  const created = await base.send('POST', '/staff/pizza/sizes', {
    name: 'Família',
    slices: 16,
    maxFlavors: 4,
    sort: 10,
  });
  const size = PizzaSize.parse(await created.json());
  const { tiers, optionGroups } = await fullCatalogOf(base.tenantId);
  const activeItems = optionGroups.flatMap((g) => g.items).filter((item) => item.active);
  await inTenant(base, async (tx) => {
    const row = { tenantId: base.tenantId, sizeId: size.id, priceCents: 9000 };
    await tx
      .insertInto('priceTierPrices')
      .values(tiers.map((tier) => ({ ...row, tierId: tier.id })))
      .execute();
    await tx
      .insertInto('optionItemPrices')
      .values(activeItems.map((item) => ({ ...row, itemId: item.id })))
      .execute();
  });
  const res = await base.send('PATCH', `/staff/pizza/sizes/${size.id}`, {
    version: 1,
    active: true,
  });
  expect(res.status).toBe(200);
  return size;
}

describe('6.3: preços completos', () => {
  it('ponto 1: ativar um tamanho exige preço em toda faixa e opção ativa', async () => {
    const base = await setup();
    const created = await base.send('POST', '/staff/pizza/sizes', {
      name: 'Família',
      slices: 16,
      maxFlavors: 4,
    });
    const size = PizzaSize.parse(await created.json());

    const res = await base.send('PATCH', `/staff/pizza/sizes/${size.id}`, {
      version: 1,
      active: true,
    });

    expect(await failure(res)).toMatchObject({ status: 422, code: 'prices_incomplete' });
  });

  it('ponto 2: criar faixa ou opção exige preço em todo tamanho ativo', async () => {
    const base = await setup();
    const large = named(base.catalog.sizes, 'Grande');
    const prices = pricesFor(base.catalog.sizes.filter((size) => size !== large));

    const tier = await base.send('POST', '/staff/pizza/tiers', { name: 'Premium', prices });
    const item = await postItem(base, base.catalog.optionGroups[0]!.id, prices);

    await expect(failure(tier)).resolves.toEqual(incomplete(large));
    await expect(failure(item)).resolves.toEqual(incomplete(large));
    await expect(fullCatalogOf(base.tenantId)).resolves.toEqual(base.catalog);
  });

  it('ponto 3: reativar uma opção exige preço em todo tamanho ativo', async () => {
    const base = await setup();
    const bacon = named(base.items, 'Bacon');
    expect((await patchItem(base, bacon.id, { version: 1, active: false })).status).toBe(200);
    // Com o Bacon inativo, o tamanho novo ativa sem preço dele.
    const family = await activateNewSize(base);

    const refused = await patchItem(base, bacon.id, { version: 2, active: true });

    await expect(failure(refused)).resolves.toEqual(incomplete(family));
    const accepted = await patchItem(base, bacon.id, {
      version: 2,
      active: true,
      prices: [...bacon.prices, { sizeId: family.id, priceCents: 1200 }],
    });
    expect(accepted.status).toBe(200);
    expect(await accepted.json()).toMatchObject({ active: true, version: 3 });
  });
});

describe('sabores', () => {
  const pepperoni = (tierId: string, extra: object = {}) => ({
    name: 'Pepperoni',
    category: 'savory',
    tierId,
    ...extra,
  });

  it('sem cor: 201, ativo e com color null', async () => {
    const base = await setup();

    const res = await postFlavor(base, pepperoni(base.catalog.tiers[0]!.id));

    expect(res.status).toBe(201);
    expect(PizzaFlavor.strict().parse(await res.json())).toMatchObject({
      color: null,
      description: '',
      active: true,
      version: 1,
    });
  });

  it('com cor: grava e aparece na loja', async () => {
    const base = await setup();

    await postFlavor(base, pepperoni(base.catalog.tiers[0]!.id, { color: '#b45309' }));

    expect(named((await catalogOf(base.host)).flavors, 'Pepperoni').color).toBe('#b45309');
  });

  it('PATCH com color null apaga a cor; sem color, ela fica', async () => {
    const base = await setup();
    const flavor = named(base.catalog.flavors, 'Calabresa');

    const kept = await patchFlavor(base, flavor.id, { version: 1, name: 'Calabresa 2' });
    expect(await kept.json()).toMatchObject({ color: '#b45309' });

    const cleared = await patchFlavor(base, flavor.id, { version: 2, color: null });
    expect(await cleared.json()).toMatchObject({ color: null, version: 3 });
  });

  it('faixa de outro tenant → tier_not_found, como um UUID qualquer, no POST e no PATCH', async () => {
    const base = await setup();
    const other = await setup();
    const foreign = other.catalog.tiers[0]!.id;
    const flavor = base.catalog.flavors[0]!;

    for (const tierId of [foreign, newId()]) {
      const expected = {
        status: 422,
        code: 'tier_not_found',
        details: [{ path: 'tierId', issue: tierId }],
      };
      await expect(failure(await postFlavor(base, pepperoni(tierId)))).resolves.toEqual(expected);
      await expect(
        failure(await patchFlavor(base, flavor.id, { version: 1, tierId })),
      ).resolves.toEqual(expected);
    }
    await expect(fullCatalogOf(base.tenantId)).resolves.toEqual(base.catalog);
  });

  it('sabor que não existe → 404, mesmo com uma faixa inválida no body', async () => {
    const base = await setup();

    const res = await patchFlavor(base, newId(), { version: 1, tierId: newId() });

    await expect(failure(res)).resolves.toEqual({ status: 404, code: 'not_found' });
  });

  it('desativado some da loja, e o quote com ele dá flavor_not_found', async () => {
    const base = await setup();
    const order = orderOf(await catalogOf(base.host));
    const flavor = named(base.catalog.flavors, 'Calabresa');

    const res = await patchFlavor(base, flavor.id, { version: 1, active: false });

    expect(res.status).toBe(200);
    expect((await catalogOf(base.host)).flavors.map((f) => f.name)).not.toContain('Calabresa');
    expect(await failure(await postQuote(base.host, order))).toMatchObject({
      status: 422,
      code: 'flavor_not_found',
    });
  });
});

describe('grupos e opções', () => {
  it('cria um grupo e muda a regra de escolha', async () => {
    const base = await setup();

    const created = await base.send('POST', '/staff/pizza/option-groups', {
      name: 'Molhos',
      minSelect: 0,
      maxSelect: 2,
    });
    expect(created.status).toBe(201);
    const group = OptionGroup.strict().parse(await created.json());
    expect(group).toMatchObject({ active: true, allowPerFraction: false, version: 1 });

    const res = await base.send('PATCH', `/staff/pizza/option-groups/${group.id}`, {
      version: 1,
      minSelect: 1,
      maxSelect: 1,
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ minSelect: 1, maxSelect: 1, version: 2 });
  });

  it('cria uma opção num grupo inativo', async () => {
    const base = await setup();
    const group = base.catalog.optionGroups[0]!;
    await base.send('PATCH', `/staff/pizza/option-groups/${group.id}`, {
      version: 1,
      active: false,
    });
    const prices = pricesFor(base.catalog.sizes);

    const res = await postItem(base, group.id, [...prices].reverse());

    expect(res.status).toBe(201);
    expect(OptionItem.strict().parse(await res.json())).toMatchObject({
      groupId: group.id,
      active: true,
      prices,
    });
  });

  it('opção num grupo de outro tenant → 404', async () => {
    const base = await setup();
    const other = await setup();

    const res = await postItem(
      base,
      other.catalog.optionGroups[0]!.id,
      pricesFor(base.catalog.sizes),
    );

    await expect(failure(res)).resolves.toEqual({ status: 404, code: 'not_found' });
    await expect(fullCatalogOf(other.tenantId)).resolves.toEqual(other.catalog);
  });

  it('PATCH de preços sem um tamanho ativo → 422, e os preços antigos ficam', async () => {
    const base = await setup();
    const bacon = named(base.items, 'Bacon');
    const medium = named(base.catalog.sizes, 'Média');

    const res = await patchItem(base, bacon.id, {
      version: 1,
      name: 'Outro nome',
      prices: pricesFor(base.catalog.sizes.filter((size) => size !== medium)),
    });

    await expect(failure(res)).resolves.toEqual(incomplete(medium));
    await expect(fullCatalogOf(base.tenantId)).resolves.toEqual(base.catalog);
  });

  it('PATCH completo substitui os preços', async () => {
    const base = await setup();
    const bacon = named(base.items, 'Bacon');
    const prices = pricesFor(base.catalog.sizes, 777);

    const res = await patchItem(base, bacon.id, { version: 1, prices });

    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ version: 2, prices });
  });
});

describe('version', () => {
  it.each(['flavors', 'option-groups', 'option-items'] as const)(
    '%s: version velha → 409',
    async (kind) => {
      const base = await setup();
      const id = {
        flavors: base.catalog.flavors[0]!.id,
        'option-groups': base.catalog.optionGroups[0]!.id,
        'option-items': base.items[0]!.id,
      }[kind];
      const path = `/staff/pizza/${kind}/${id}`;
      expect((await base.send('PATCH', path, { version: 1, name: 'Nova' })).status).toBe(200);

      const res = await base.send('PATCH', path, { version: 1, name: 'Velha' });

      await expect(failure(res)).resolves.toEqual({ status: 409, code: 'version_conflict' });
    },
  );
});

describe('catalog_limit_reached', () => {
  const ids = () => Array.from({ length: 200 }, (_, i) => ({ id: newId(), name: `Item ${i}` }));
  const empty: PizzaCatalogRows = {
    sizes: [],
    tiers: [],
    tierPrices: [],
    flavors: [],
    optionGroups: [],
    optionItems: [],
    optionItemPrices: [],
  };

  async function refusedAt(rows: PizzaCatalogRows, path: string, body: object) {
    const base = await staffSetup('owner', null);
    await inTenant(base, (tx) => insertPizzaCatalog(tx, rows));
    return failure(await base.send('POST', path, body));
  }

  const LIMIT = { status: 422, code: 'catalog_limit_reached' };
  const group = { minSelect: 0, maxSelect: 1 };

  it('200 sabores', async () => {
    const tier = { id: newId(), name: 'Única' };
    const rows = {
      ...empty,
      tiers: [tier],
      flavors: ids().map((row) => ({ ...row, tierId: tier.id, category: 'savory' })),
    };

    await expect(
      refusedAt(rows, '/staff/pizza/flavors', {
        name: 'Mais um',
        category: 'savory',
        tierId: tier.id,
      }),
    ).resolves.toEqual(LIMIT);
  });

  it('200 grupos', async () => {
    const rows = { ...empty, optionGroups: ids().map((row) => ({ ...row, ...group })) };

    await expect(
      refusedAt(rows, '/staff/pizza/option-groups', { name: 'Mais um', ...group }),
    ).resolves.toEqual(LIMIT);
  });

  it('200 opções, somando todos os grupos', async () => {
    const groups = [
      { id: newId(), name: 'A', ...group },
      { id: newId(), name: 'B', ...group },
    ];
    const rows = {
      ...empty,
      optionGroups: groups,
      optionItems: ids().map((row, i) => ({ ...row, groupId: groups[i % 2]!.id })),
    };

    await expect(
      refusedAt(rows, `/staff/pizza/option-groups/${groups[0]!.id}/items`, {
        name: 'Mais uma',
        prices: [],
      }),
    ).resolves.toEqual(LIMIT);
  });
});
