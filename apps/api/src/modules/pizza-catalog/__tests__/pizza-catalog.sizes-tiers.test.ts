// Tamanhos e faixas no admin (spec 001, 6.2 e 6.3).
import { PizzaSize, PriceTier, type StaffPizzaCatalog } from '@foodflow/contracts';
import { describe, expect, it, vi } from 'vitest';
import { withTenant, type TenantTx } from '../../../platform/db/with-tenant.js';
import { newId } from '../../../platform/ids.js';
import { insertPizzaCatalog } from '../pizza-catalog.repository.js';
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

const itemsOf = (catalog: StaffPizzaCatalog) => catalog.optionGroups.flatMap((g) => g.items);

const inTenant = <T>({ tenantId }: Setup, run: (tx: TenantTx) => Promise<T>) =>
  withTenant({ tenantId, accountId: null }, run);

async function setup() {
  const base = await staffSetup();
  const catalog = await fullCatalogOf(base.tenantId);
  return { ...base, catalog };
}

/** A resposta de erro sem a mensagem, que não importa aqui. */
async function failure(res: Response) {
  const { status, code, details } = await errorOf(res);
  return { status, code, ...(details ? { details } : {}) };
}

/** A "Família" nasce inativa, depois dos quatro tamanhos do seed. */
async function createFamily({ send }: Setup): Promise<PizzaSize> {
  const res = await send('POST', '/staff/pizza/sizes', {
    name: 'Família',
    slices: 16,
    maxFlavors: 4,
    sort: 10,
  });
  expect(res.status).toBe(201);
  return PizzaSize.parse(await res.json());
}

const activate = ({ send }: Setup, size: { id: string }, version = 1) =>
  send('PATCH', `/staff/pizza/sizes/${size.id}`, { version, active: true });

/** Grava, direto no banco, o preço do tamanho nas faixas e nas opções dadas. */
async function priceDirectly(
  base: Setup,
  sizeId: string,
  { tiers = [], items = [] }: { tiers?: { id: string }[]; items?: { id: string }[] },
) {
  await inTenant(base, async (tx) => {
    const row = { tenantId: base.tenantId, sizeId, priceCents: 9000 };
    if (tiers.length > 0) {
      await tx
        .insertInto('priceTierPrices')
        .values(tiers.map((tier) => ({ ...row, tierId: tier.id })))
        .execute();
    }
    if (items.length > 0) {
      await tx
        .insertInto('optionItemPrices')
        .values(items.map((item) => ({ ...row, itemId: item.id })))
        .execute();
    }
  });
}

const removeTierPrice = (base: Setup, tierId: string, sizeId: string) =>
  inTenant(base, (tx) =>
    tx
      .deleteFrom('priceTierPrices')
      .where('tenantId', '=', base.tenantId)
      .where('tierId', '=', tierId)
      .where('sizeId', '=', sizeId)
      .execute(),
  );

describe('POST /staff/pizza/sizes', () => {
  it('cria inativo, com version 1 e sem diâmetro', async () => {
    const { send } = await setup();

    const res = await send('POST', '/staff/pizza/sizes', {
      name: 'Broto',
      slices: 4,
      maxFlavors: 1,
    });

    expect(res.status).toBe(201);
    expect(PizzaSize.strict().parse(await res.json())).toMatchObject({
      name: 'Broto',
      diameterCm: null,
      sort: 0,
      active: false,
      version: 1,
    });
  });
});

describe('edição com version', () => {
  it.each(['sizes', 'tiers'] as const)(
    '%s: certo → version + 1; velho → 409; id que não existe → 404',
    async (kind) => {
      const { send, catalog } = await setup();
      const path = `/staff/pizza/${kind}/${catalog[kind][0]!.id}`;

      const ok = await send('PATCH', path, { version: 1, name: 'Nova' });
      expect(ok.status).toBe(200);
      expect(await ok.json()).toMatchObject({ name: 'Nova', version: 2 });

      await expect(
        failure(await send('PATCH', path, { version: 1, name: 'Velha' })),
      ).resolves.toEqual({ status: 409, code: 'version_conflict' });
      await expect(
        failure(await send('PATCH', `/staff/pizza/${kind}/${newId()}`, { version: 1, sort: 1 })),
      ).resolves.toEqual({ status: 404, code: 'not_found' });
    },
  );

  it('ativar com version velha → 409, mesmo faltando preços', async () => {
    const base = await setup();
    const family = await createFamily(base);

    await expect(failure(await activate(base, family, 7))).resolves.toEqual({
      status: 409,
      code: 'version_conflict',
    });
  });
});

describe('6.3: ativar um tamanho', () => {
  it('lista o que falta, faixas antes, e ativa depois dos preços', async () => {
    const base = await setup();
    const { send, catalog, host } = base;
    const family = await createFamily(base);
    const items = itemsOf(catalog);

    await expect(failure(await activate(base, family))).resolves.toEqual({
      status: 422,
      code: 'prices_incomplete',
      details: [
        ...catalog.tiers.map((tier) => ({ path: 'tierId', issue: tier.id })),
        ...items.map((item) => ({ path: 'itemId', issue: item.id })),
      ],
    });
    expect(catalog.tiers).toHaveLength(3);
    expect(items.map((i) => i.name)).toEqual([
      'Sem borda recheada',
      'Catupiry',
      'Cheddar',
      'Bacon',
      'Azeitona preta',
    ]);

    for (const tier of catalog.tiers) {
      const res = await send('PATCH', `/staff/pizza/tiers/${tier.id}`, {
        version: 1,
        prices: [...tier.prices, { sizeId: family.id, priceCents: 9990 }],
      });
      expect(res.status).toBe(200);
    }
    await priceDirectly(base, family.id, { items });

    const res = await activate(base, family);

    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ active: true, version: 2 });
    expect((await catalogOf(host)).sizes).toHaveLength(5);
  });

  it('um tamanho já ativo não é checado de novo', async () => {
    const base = await setup();
    const medium = named(base.catalog.sizes, 'Média');
    await removeTierPrice(base, base.catalog.tiers[0]!.id, medium.id);

    expect((await activate(base, medium)).status).toBe(200);
  });

  it('opção inativa sem preço não bloqueia', async () => {
    const base = await setup();
    const family = await createFamily(base);
    const items = itemsOf(base.catalog);
    const bacon = named(items, 'Bacon');
    await priceDirectly(base, family.id, {
      tiers: base.catalog.tiers,
      items: items.filter((item) => item !== bacon),
    });
    await inTenant(base, (tx) =>
      tx.updateTable('optionItems').set({ active: false }).where('id', '=', bacon.id).execute(),
    );

    expect((await activate(base, family)).status).toBe(200);
  });

  it('opção ativa de um grupo inativo bloqueia', async () => {
    const base = await setup();
    const family = await createFamily(base);
    const extras = named(base.catalog.optionGroups, 'Adicionais');
    await priceDirectly(base, family.id, {
      tiers: base.catalog.tiers,
      items: named(base.catalog.optionGroups, 'Borda').items,
    });
    await inTenant(base, (tx) =>
      tx.updateTable('optionGroups').set({ active: false }).where('id', '=', extras.id).execute(),
    );

    await expect(failure(await activate(base, family))).resolves.toEqual({
      status: 422,
      code: 'prices_incomplete',
      details: extras.items.map((item) => ({ path: 'itemId', issue: item.id })),
    });
  });

  it('desativar não checa preço', async () => {
    const base = await setup();
    const medium = named(base.catalog.sizes, 'Média');

    const res = await base.send('PATCH', `/staff/pizza/sizes/${medium.id}`, {
      version: 1,
      active: false,
    });

    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ active: false, version: 2 });
  });
});

describe('6.3: preços de faixa', () => {
  const post = ({ send }: Setup, prices: unknown) =>
    send('POST', '/staff/pizza/tiers', { name: 'Premium', prices });

  it('POST sem um tamanho ativo → 422, e nada é gravado', async () => {
    const base = await setup();
    const giant = named(base.catalog.sizes, 'Gigante');

    const res = await post(base, pricesFor(base.catalog.sizes.filter((s) => s !== giant)));

    await expect(failure(res)).resolves.toEqual({
      status: 422,
      code: 'prices_incomplete',
      details: [{ path: 'sizeId', issue: giant.id }],
    });
    await expect(fullCatalogOf(base.tenantId)).resolves.toEqual(base.catalog);
  });

  it('POST completo → 201, com os preços na ordem dos tamanhos', async () => {
    const base = await setup();
    const prices = pricesFor(base.catalog.sizes);

    const res = await post(base, [...prices].reverse());

    expect(res.status).toBe(201);
    const tier = PriceTier.strict().parse(await res.json());
    expect(tier).toMatchObject({ name: 'Premium', version: 1, prices });
  });

  it('preço de tamanho inativo é gravado, e a loja não o vê', async () => {
    const base = await setup();
    const family = await createFamily(base);

    const res = await post(base, pricesFor([...base.catalog.sizes, family]));

    expect(res.status).toBe(201);
    const { id } = PriceTier.parse(await res.json());
    const inAdmin = named((await fullCatalogOf(base.tenantId)).tiers, 'Premium');
    expect(inAdmin.prices.map((p) => p.sizeId)).toContain(family.id);
    const inStore = (await catalogOf(base.host)).tiers.find((tier) => tier.id === id);
    expect(inStore?.prices.map((p) => p.sizeId)).toEqual(base.catalog.sizes.map((s) => s.id));
  });

  it('PATCH sem um tamanho ativo → 422, e a transação desfaz tudo', async () => {
    const base = await setup();
    const medium = named(base.catalog.sizes, 'Média');
    const tier = named(base.catalog.tiers, 'Especial');

    const res = await base.send('PATCH', `/staff/pizza/tiers/${tier.id}`, {
      version: 1,
      name: 'Outro nome',
      prices: pricesFor(base.catalog.sizes.filter((s) => s !== medium)),
    });

    await expect(failure(res)).resolves.toEqual({
      status: 422,
      code: 'prices_incomplete',
      details: [{ path: 'sizeId', issue: medium.id }],
    });
    await expect(fullCatalogOf(base.tenantId)).resolves.toEqual(base.catalog);
  });

  it('PATCH completo substitui os preços, e o quote passa a usar o novo', async () => {
    const base = await setup();
    const medium = named(base.catalog.sizes, 'Média');
    const tier = named(base.catalog.tiers, 'Especial');
    const prices = tier.prices.map((price) =>
      price.sizeId === medium.id ? { ...price, priceCents: 6000 } : price,
    );

    const res = await base.send('PATCH', `/staff/pizza/tiers/${tier.id}`, { version: 1, prices });

    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ version: 2, prices });
    const quote = await postQuote(base.host, orderOf(await catalogOf(base.host)));
    expect(await quote.json()).toMatchObject({ baseCents: 6000 });
  });

  it('tamanho de outro tenant → size_not_found, como um UUID qualquer', async () => {
    const base = await setup();
    const other = await setup();
    const answer = async (sizeId: string) => {
      const res = await post(base, [...pricesFor(base.catalog.sizes), { sizeId, priceCents: 1 }]);
      const body = await failure(res);
      // O id enviado volta no details: só ele pode mudar.
      expect(body.details).toEqual([{ path: 'sizeId', issue: sizeId }]);
      return { status: body.status, code: body.code };
    };

    const foreign = await answer(other.catalog.sizes[0]!.id);

    expect(foreign).toEqual({ status: 422, code: 'size_not_found' });
    await expect(answer(newId())).resolves.toEqual(foreign);
  });
});

describe('catalog_limit_reached', () => {
  const full = Array.from({ length: 200 }, (_, i) => ({ id: newId(), name: `Item ${i}` }));

  it.each([
    ['sizes', { name: 'Mais um', slices: 4, maxFlavors: 1 }],
    ['tiers', { name: 'Mais uma', prices: [] }],
  ] as const)('com 200 em %s, o POST → 422', async (kind, body) => {
    const base = await staffSetup('owner', null);
    await inTenant(base, (tx) =>
      insertPizzaCatalog(tx, {
        sizes: kind === 'sizes' ? full.map((row) => ({ ...row, slices: 4, maxFlavors: 1 })) : [],
        tiers: kind === 'tiers' ? full : [],
        tierPrices: [],
        flavors: [],
        optionGroups: [],
        optionItems: [],
        optionItemPrices: [],
      }),
    );

    const res = await base.send('POST', `/staff/pizza/${kind}`, body);

    await expect(failure(res)).resolves.toEqual({ status: 422, code: 'catalog_limit_reached' });
  });
});
