// Concorrência dos preços completos (spec 001, 6.3): pool maior para as transações disputarem.
import { beforeAll, describe, expect, it } from 'vitest';
import { addMembership, createAccount } from '../../../../test/factories.js';
import { fakeClock, testConfig } from '../../../../test/http.js';
import { closeDb, initDb } from '../../../platform/db/kysely.js';
import type { ServiceContext } from '../../../platform/http/service-context.js';
import { createSize, createTier, updateSize } from '../pizza-catalog.service.js';
import { fullCatalogOf, pizzaStore, pricesFor } from './fixtures.js';

// Uma rodada só pode passar por sorte sem a trava; várias, não.
const ROUNDS = 20;

beforeAll(async () => {
  await closeDb();
  initDb({ ...testConfig().db, max: 10 });
});

/** Um tamanho ativo, para a trava ter o que travar, e um inativo ainda sem preço. */
async function newCatalog() {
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
