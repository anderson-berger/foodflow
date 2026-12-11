// Concorrência do admin do cardápio (spec 013, C3): pool maior para as transações disputarem.
import { beforeAll, describe, expect, it } from 'vitest';
import { addMembership, createAccount, createTenant } from '../../../../test/factories.js';
import { fakeClock, testConfig } from '../../../../test/http.js';
import { closeDb, initDb } from '../../../platform/db/kysely.js';
import type { ServiceContext } from '../../../platform/http/service-context.js';
import {
  createGrid,
  createCategory,
  createIngredient,
  createProduct,
  createSize,
  createTier,
  createVariant,
  updateSize,
  updateVariant,
} from '../menu.service.js';
import {
  createOptionGroup,
  createOptionItem,
  setProductOptionGroups,
} from '../menu.options.service.js';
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

describe('ativar um tamanho e criar um produto com preço próprio sem o preço dele, ao mesmo tempo', () => {
  it('uma das duas é recusada, e nenhum produto fica sem preço de tamanho ativo', async () => {
    for (let round = 0; round < ROUNDS; round++) {
      const ctx = await emptyStore();
      const grid = await createGrid(ctx, { name: 'Pizza' });
      const sizeInput = { gridId: grid.id, maxParts: 2, diameterCm: null, slices: null };
      const base = await createSize(ctx, { ...sizeInput, name: 'Média' });
      const target = await createSize(ctx, { ...sizeInput, name: 'Grande' });
      await updateSize(ctx, base.id, { version: 1, active: true });
      const category = await createCategory(ctx, { name: 'Salgadas', gridId: grid.id });

      const results = await Promise.allSettled([
        updateSize(ctx, target.id, { version: 1, active: true }),
        createProduct(ctx, {
          categoryId: category.id,
          name: 'Calabresa',
          description: '',
          color: null,
          featured: false,
          prices: [{ sizeId: base.id, priceCents: 4000 }],
          ingredientIds: [],
        }),
      ]);

      expect(failureCodes(results)).toEqual(['prices_incomplete']);
      const menu = await fullMenuOf(ctx.tenantId);
      const activeSizes = menu.grids[0]!.sizes.filter((size) => size.active).map((s) => s.id);
      for (const product of menu.products) {
        expect(product.prices.map((p) => p.sizeId)).toEqual(expect.arrayContaining(activeSizes));
      }
    }
  }, 60_000);
});

describe('desativar as duas variações ativas de um produto, ao mesmo tempo', () => {
  it('só uma sai: o produto ativo fica com uma variação ativa', async () => {
    for (let round = 0; round < ROUNDS; round++) {
      const ctx = await emptyStore();
      const category = await createCategory(ctx, { name: 'Bebidas' });
      const product = await createProduct(ctx, {
        categoryId: category.id,
        name: 'Guaraná',
        description: '',
        color: null,
        featured: false,
        variants: [{ name: 'Lata', priceCents: 600 }],
        ingredientIds: [],
      });
      const second = await createVariant(ctx, product.id, { name: '2 L', priceCents: 1200 });

      const results = await Promise.allSettled([
        updateVariant(ctx, product.variants[0]!.id, { version: 1, active: false }),
        updateVariant(ctx, second.id, { version: 1, active: false }),
      ]);

      expect(failureCodes(results)).toEqual(['product_without_variant']);
      const stored = (await fullMenuOf(ctx.tenantId)).products[0]!;
      expect(stored.variants.filter((v) => v.active)).toHaveLength(1);
    }
  }, 60_000);
});

describe('ativar um tamanho e criar uma opção de grade sem o preço dele, ao mesmo tempo', () => {
  it('uma das duas é recusada, e nenhuma opção fica sem preço de tamanho ativo', async () => {
    for (let round = 0; round < ROUNDS; round++) {
      const ctx = await emptyStore();
      const grid = await createGrid(ctx, { name: 'Pizza' });
      const sizeInput = { gridId: grid.id, maxParts: 2, diameterCm: null, slices: null };
      const base = await createSize(ctx, { ...sizeInput, name: 'Média' });
      const target = await createSize(ctx, { ...sizeInput, name: 'Grande' });
      await updateSize(ctx, base.id, { version: 1, active: true });
      const group = await createOptionGroup(ctx, {
        name: 'Borda',
        minSelect: 0,
        maxSelect: 1,
        gridId: grid.id,
        allowPerPart: false,
      });

      const results = await Promise.allSettled([
        updateSize(ctx, target.id, { version: 1, active: true }),
        createOptionItem(ctx, group.id, {
          name: 'Catupiry',
          prices: [{ sizeId: base.id, priceCents: 800 }],
        }),
      ]);

      expect(failureCodes(results)).toEqual(['prices_incomplete']);
      const menu = await fullMenuOf(ctx.tenantId);
      const activeSizes = menu.grids[0]!.sizes.filter((size) => size.active).map((s) => s.id);
      for (const item of menu.optionGroups[0]!.items) {
        expect(item.prices.map((p) => p.sizeId)).toEqual(expect.arrayContaining(activeSizes));
      }
    }
  }, 60_000);
});

describe('ligar um grupo com combo a um produto e fazer dele alvo de combo, ao mesmo tempo', () => {
  it('uma das duas é recusada: não nasce combo dentro de combo', async () => {
    for (let round = 0; round < ROUNDS; round++) {
      const ctx = await emptyStore();
      const category = await createCategory(ctx, { name: 'Bebidas' });
      const product = (name: string) =>
        createProduct(ctx, {
          categoryId: category.id,
          name,
          description: '',
          color: null,
          featured: false,
          variants: [{ name: 'Único', priceCents: 500 }],
          ingredientIds: [],
        });
      const [outer, inner] = [await product('Combo'), await product('Coca')];
      const group = (name: string) =>
        createOptionGroup(ctx, { name, minSelect: 0, maxSelect: 1, allowPerPart: false });
      const [withCombo, empty] = [await group('Leva a Coca'), await group('Vazio')];
      await createOptionItem(ctx, withCombo.id, {
        variantId: inner.variants[0]!.id,
        priceCents: 0,
      });

      // O produto "Combo" recebe um grupo com combo; ao mesmo tempo, vira alvo de outra opção.
      const results = await Promise.allSettled([
        setProductOptionGroups(ctx, outer.id, [withCombo.id]),
        createOptionItem(ctx, empty.id, { variantId: outer.variants[0]!.id, priceCents: 0 }),
      ]);

      expect(failureCodes(results)).toEqual(['combo_nesting_not_allowed']);
    }
  }, 60_000);
});
