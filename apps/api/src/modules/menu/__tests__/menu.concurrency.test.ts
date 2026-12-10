// Concorrência do admin do cardápio (spec 013, C3): pool maior para as transações disputarem.
import { beforeAll, describe, expect, it } from 'vitest';
import { addMembership, createAccount, createTenant } from '../../../../test/factories.js';
import { fakeClock, testConfig } from '../../../../test/http.js';
import { closeDb, initDb } from '../../../platform/db/kysely.js';
import type { ServiceContext } from '../../../platform/http/service-context.js';
import {
  createGrid,
  createIngredient,
  createSize,
  createTier,
  updateSize,
} from '../menu.service.js';
import { fullMenuOf } from './fixtures.js';

// Uma rodada só pode passar por sorte sem a trava; várias, não.
const ROUNDS = 20;

beforeAll(async () => {
  await closeDb();
  initDb({ ...testConfig().db, max: 10 });
});

async function emptyStore() {
  const tenant = await createTenant();
  const accountId = (await createAccount()).id;
  const ctx: ServiceContext = {
    tenantId: tenant.id,
    accountId,
    membershipId: await addMembership(tenant.id, accountId, 'owner'),
    role: 'owner',
    unitScope: 'all',
    clock: fakeClock(),
  };
  return ctx;
}

const failureCodes = (results: PromiseSettledResult<unknown>[]) =>
  results.flatMap((result) =>
    result.status === 'rejected' ? [(result.reason as { code?: string }).code] : [],
  );

describe('ativar um tamanho e criar uma faixa sem o preço dele, ao mesmo tempo', () => {
  it('uma das duas é recusada, e nenhuma faixa fica sem preço de tamanho ativo', async () => {
    for (let round = 0; round < ROUNDS; round++) {
      const ctx = await emptyStore();
      const grid = await createGrid(ctx, { name: 'Pizza' });
      const base = await createSize(ctx, {
        gridId: grid.id,
        name: 'Média',
        maxParts: 2,
        diameterCm: null,
        slices: null,
      });
      const target = await createSize(ctx, {
        gridId: grid.id,
        name: 'Grande',
        maxParts: 2,
        diameterCm: null,
        slices: null,
      });
      await updateSize(ctx, base.id, { version: 1, active: true });

      const results = await Promise.allSettled([
        updateSize(ctx, target.id, { version: 1, active: true }),
        createTier(ctx, {
          gridId: grid.id,
          name: 'Tradicional',
          prices: [{ sizeId: base.id, priceCents: 4000 }],
        }),
      ]);

      expect(failureCodes(results)).toEqual(['prices_incomplete']);
      const menu = await fullMenuOf(ctx.tenantId);
      const activeSizes = menu.grids[0]!.sizes.filter((size) => size.active).map((s) => s.id);
      for (const tier of menu.tiers) {
        expect(tier.prices.map((p) => p.sizeId)).toEqual(expect.arrayContaining(activeSizes));
      }
    }
  }, 60_000);
});

describe('dois ingredientes com o mesmo nome, ao mesmo tempo', () => {
  it('só um é criado', async () => {
    for (let round = 0; round < ROUNDS; round++) {
      const ctx = await emptyStore();

      const results = await Promise.allSettled([
        createIngredient(ctx, { name: 'Catupiry' }),
        createIngredient(ctx, { name: 'catupíry' }),
      ]);

      expect(failureCodes(results)).toEqual(['ingredient_duplicated']);
      expect((await fullMenuOf(ctx.tenantId)).ingredients).toHaveLength(1);
    }
  }, 60_000);
});
