// Concorrência dos preços completos (spec 001, 6.3): pool maior para as transações disputarem.
import { beforeAll, describe, expect, it } from 'vitest';
import { addMembership, createAccount } from '../../../../test/factories.js';
import { fakeClock, testConfig } from '../../../../test/http.js';
import { closeDb, initDb } from '../../../platform/db/kysely.js';
import { withTenant } from '../../../platform/db/with-tenant.js';
import type { ServiceContext } from '../../../platform/http/service-context.js';
import { newId } from '../../../platform/ids.js';
import { lockCatalog } from '../pizza-catalog.lock.js';
import { insertTier } from '../pizza-catalog.repository.js';
import {
  createItem,
  createSize,
  createTier,
  updateGroup,
  updateItem,
  updateSize,
  updateTier,
} from '../pizza-catalog.service.js';
import { fullCatalogOf, pizzaStore, pricesFor } from './fixtures.js';

// Uma rodada só pode passar por sorte sem a trava; várias, não.
const ROUNDS = 20;

beforeAll(async () => {
  await closeDb();
  initDb({ ...testConfig().db, max: 10 });
});

/** Uma loja sem catálogo e o contexto do dono. */
async function emptyCatalog() {
  const { tenant } = await pizzaStore(null);
  const accountId = (await createAccount()).id;
  const ctx: ServiceContext = {
    tenantId: tenant.id,
    accountId,
    membershipId: await addMembership(tenant.id, accountId, 'owner'),
    role: 'owner',
    unitScope: 'all',
    clock: fakeClock(),
  };
  const newSize = (name: string) =>
    createSize(ctx, { name, diameterCm: null, slices: 8, maxFlavors: 2, sort: 0 });
  return { ctx, newSize };
}

/** Um tamanho ativo e um inativo ainda sem preço. */
async function newCatalog() {
  const { ctx, newSize } = await emptyCatalog();
  const base = await newSize('Média');
  await updateSize(ctx, base.id, { version: 1, active: true });
  return { ctx, base, pending: await newSize('Grande') };
}

describe('ativar um tamanho e criar uma faixa sem o preço dele, ao mesmo tempo', () => {
  it('só um dos dois passa, e nenhum tamanho ativo fica sem preço', async () => {
    for (let round = 0; round < ROUNDS; round++) {
      const { ctx, base, pending } = await newCatalog();

      const results = await Promise.allSettled([
        updateSize(ctx, pending.id, { version: 1, active: true }),
        createTier(ctx, { name: 'Tradicional', sort: 0, prices: pricesFor([base]) }),
      ]);

      const failures = results.flatMap((result) =>
        result.status === 'rejected' ? [(result.reason as { code?: string }).code] : [],
      );
      expect(failures).toEqual(['prices_incomplete']);

      const { sizes, tiers } = await fullCatalogOf(ctx.tenantId);
      for (const tier of tiers) {
        const priced = tier.prices.map((price) => price.sizeId);
        for (const size of sizes.filter((s) => s.active)) expect(priced).toContain(size.id);
      }
    }
  }, 30_000);
});

/** Uma promessa que o teste resolve na hora que quiser. */
function gate() {
  let open!: () => void;
  const opened = new Promise<void>((resolve) => (open = resolve));
  return { open, opened };
}

describe('loja ainda sem nenhum tamanho', () => {
  it('a trava vale mesmo assim: a ativação espera a faixa ser gravada', async () => {
    const { ctx, newSize } = await emptyCatalog();
    const locked = gate();
    const release = gate();
    // Faz o papel de um createTier que pegou a trava quando não havia tamanho.
    const holder = withTenant(ctx, async (tx) => {
      await lockCatalog(tx);
      locked.open();
      await release.opened;
      await insertTier(tx, { id: newId(), name: 'Tradicional' });
    });
    await locked.opened;

    const size = await newSize('Média');
    let settled = false;
    const activation = updateSize(ctx, size.id, { version: 1, active: true }).finally(() => {
      settled = true;
    });
    const outcome = expect(activation).rejects.toMatchObject({ code: 'prices_incomplete' });
    // Tempo de sobra para a ativação terminar, se nada a segurasse.
    await new Promise((resolve) => setTimeout(resolve, 500));
    const settledWhileLocked = settled;
    release.open();
    await holder;

    expect(settledWhileLocked).toBe(false);
    await outcome;
  });
});

/** O contexto do dono de uma loja com o cardápio de demonstração. */
async function demoCatalog() {
  const { tenant } = await pizzaStore();
  const accountId = (await createAccount()).id;
  const ctx: ServiceContext = {
    tenantId: tenant.id,
    accountId,
    membershipId: await addMembership(tenant.id, accountId, 'owner'),
    role: 'owner',
    unitScope: 'all',
    clock: fakeClock(),
  };
  const catalog = await fullCatalogOf(tenant.id);
  const group = catalog.optionGroups[0]!;
  return {
    ctx,
    group,
    item: group.items[0]!,
    tier: catalog.tiers[0]!,
    prices: pricesFor(catalog.sizes),
  };
}

type Demo = Awaited<ReturnType<typeof demoCatalog>>;

/** Todo caminho que grava preço ou muda o que um grupo consegue atender. */
const WAITS_FOR_LOCK: [string, (demo: Demo) => Promise<unknown>][] = [
  [
    'trocar preços de uma faixa',
    ({ ctx, tier, prices }) => updateTier(ctx, tier.id, { version: 1, prices }),
  ],
  [
    'criar uma opção',
    ({ ctx, group, prices }) => createItem(ctx, group.id, { name: 'Nova', sort: 0, prices }),
  ],
  [
    'trocar preços de uma opção',
    ({ ctx, item, prices }) => updateItem(ctx, item.id, { version: 1, prices }),
  ],
  ['ativar uma opção', ({ ctx, item }) => updateItem(ctx, item.id, { version: 1, active: true })],
  [
    'desativar uma opção',
    ({ ctx, item }) => updateItem(ctx, item.id, { version: 1, active: false }),
  ],
  [
    'mudar o mínimo de um grupo',
    ({ ctx, group }) => updateGroup(ctx, group.id, { version: 1, minSelect: 1, maxSelect: 1 }),
  ],
  ['ativar um grupo', ({ ctx, group }) => updateGroup(ctx, group.id, { version: 1, active: true })],
];

describe('a trava do tenant', () => {
  it.each(WAITS_FOR_LOCK)('%s espera quem tem a trava', async (_, write) => {
    const demo = await demoCatalog();
    const locked = gate();
    const release = gate();
    const holder = withTenant(demo.ctx, async (tx) => {
      await lockCatalog(tx);
      locked.open();
      await release.opened;
    });
    await locked.opened;

    let settled = false;
    const writing = write(demo).finally(() => {
      settled = true;
    });
    // Tempo de sobra para a gravação terminar, se nada a segurasse.
    await new Promise((resolve) => setTimeout(resolve, 500));
    const settledWhileLocked = settled;
    release.open();
    await Promise.all([holder, writing]);

    expect(settledWhileLocked).toBe(false);
  });
});
