// Concorrência dos preços completos (spec 001, 6.3): pool maior para as transações disputarem.
import { beforeAll, describe, expect, it } from 'vitest';
import { addMembership, createAccount } from '../../../../test/factories.js';
import { fakeClock, testConfig } from '../../../../test/http.js';
import { closeDb, initDb } from '../../../platform/db/kysely.js';
import { withTenant } from '../../../platform/db/with-tenant.js';
import type { ServiceContext } from '../../../platform/http/service-context.js';
import { newId } from '../../../platform/ids.js';
import { lockCatalogPrices } from '../pizza-catalog.prices.js';
import { insertTier } from '../pizza-catalog.repository.js';
import { createSize, createTier, updateSize } from '../pizza-catalog.service.js';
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
      await lockCatalogPrices(tx);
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
