// Concorrência do admin de produtos (spec 004, 14.2: K1 e K2): pool maior para as transações disputarem.
import { beforeAll, describe, expect, it } from 'vitest';
import { addMembership, createAccount } from '../../../../test/factories.js';
import { fakeClock, testConfig } from '../../../../test/http.js';
import { closeDb, initDb } from '../../../platform/db/kysely.js';
import type { ServiceContext } from '../../../platform/http/service-context.js';
import {
  createCategory,
  createGroup,
  createItem,
  createProduct,
  updateGroup,
  updateItem,
  updateVariant,
} from '../product-catalog.service.js';
import { fullProductCatalogOf, productStore } from './fixtures.js';

// Uma rodada só pode passar por sorte sem a trava; várias, não.
const ROUNDS = 20;

beforeAll(async () => {
  await closeDb();
  initDb({ ...testConfig().db, max: 10 });
});

/** Uma loja sem produtos e o contexto do dono. */
async function emptyStore() {
  const { tenant } = await productStore(null);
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

describe('K1. desativar duas opções de um grupo de mínimo 2 com 3 ativas, ao mesmo tempo', () => {
  it('só uma passa, e o grupo termina com 2 ativas', async () => {
    for (let round = 0; round < ROUNDS; round++) {
      const ctx = await emptyStore();
      const group = await createGroup(ctx, { name: 'Molhos', minSelect: 0, maxSelect: 3 });
      const items = [];
      for (const name of ['Cheddar', 'Bacon', 'Ovo']) {
        items.push(await createItem(ctx, group.id, { name, priceCents: 300 }));
      }
      await updateGroup(ctx, group.id, { version: 1, minSelect: 2, maxSelect: 3 });

      const results = await Promise.allSettled([
        updateItem(ctx, items[0]!.id, { version: 1, active: false }),
        updateItem(ctx, items[1]!.id, { version: 1, active: false }),
      ]);

      expect(failureCodes(results)).toEqual(['option_group_unsatisfiable']);
      const stored = (await fullProductCatalogOf(ctx.tenantId)).optionGroups[0]!;
      expect(stored.items.filter((item) => item.active)).toHaveLength(2);
    }
  }, 60_000);
});

describe('K2. desativar as duas variações ativas de um produto ativo, ao mesmo tempo', () => {
  it('só uma passa, e sobra uma variação ativa', async () => {
    for (let round = 0; round < ROUNDS; round++) {
      const ctx = await emptyStore();
      const category = await createCategory(ctx, { name: 'Bebidas' });
      const product = await createProduct(ctx, {
        categoryId: category.id,
        name: 'Suco',
        description: '',
        featured: false,
        variants: [
          { name: 'Copo', priceCents: 800 },
          { name: 'Jarra', priceCents: 2000 },
        ],
      });

      const results = await Promise.allSettled(
        product.variants.map((variant) =>
          updateVariant(ctx, variant.id, { version: 1, active: false }),
        ),
      );

      expect(failureCodes(results)).toEqual(['product_without_variant']);
      const stored = (await fullProductCatalogOf(ctx.tenantId)).products[0]!;
      expect(stored.variants.filter((variant) => variant.active)).toHaveLength(1);
    }
  }, 60_000);
});
