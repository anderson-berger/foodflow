// Gravação do catálogo de produtos e seed de demonstração (spec 004, 12; tarefa 004/T03: S1 e S2; o S3 está em cli/__tests__/dev-seed.test.ts).
import { describe, expect, it } from 'vitest';
import { createTenant } from '../../../../test/factories.js';
import { DEMO_PRODUCT_SEED, seedProductCatalog } from '../index.js';
import { inTenant } from './fixtures.js';

const TABLES = [
  'productCategories',
  'products',
  'productVariants',
  'productOptionGroups',
  'productOptionItems',
  'productOptionGroupLinks',
  'catalogSettings',
] as const;

/** Sem filtro por tenant: quem isola é o RLS. */
const rowCounts = (tenantId: string) =>
  inTenant(tenantId, async (tx) => {
    const counts: Record<string, number> = {};
    for (const table of TABLES) {
      counts[table] = (await tx.selectFrom(table).select('tenantId').execute()).length;
    }
    return counts;
  });

describe('seedProductCatalog', () => {
  it('grava o cardápio da seção 12 e o sort na ordem do seed', async () => {
    const { id } = await createTenant();

    await expect(inTenant(id, (tx) => seedProductCatalog(tx, DEMO_PRODUCT_SEED))).resolves.toBe(
      true,
    );

    await expect(rowCounts(id)).resolves.toEqual({
      productCategories: 2,
      products: 3,
      productVariants: 5,
      productOptionGroups: 1,
      productOptionItems: 2,
      productOptionGroupLinks: 1,
      catalogSettings: 0,
    });
    const products = await inTenant(id, (tx) =>
      tx.selectFrom('products').select(['name', 'sort', 'featured']).orderBy('name').execute(),
    );
    expect(products).toEqual([
      { name: 'Coca-Cola', sort: 0, featured: true },
      { name: 'Guaraná', sort: 1, featured: false },
      { name: 'Pudim', sort: 0, featured: false },
    ]);
  });

  it('S1: duas vezes no mesmo tenant não muda as contagens', async () => {
    const { id } = await createTenant();
    await inTenant(id, (tx) => seedProductCatalog(tx, DEMO_PRODUCT_SEED));
    const first = await rowCounts(id);

    await expect(inTenant(id, (tx) => seedProductCatalog(tx, DEMO_PRODUCT_SEED))).resolves.toBe(
      false,
    );

    await expect(rowCounts(id)).resolves.toEqual(first);
  });

  it('S2: grupo desconhecido no seed lança Error', async () => {
    const { id } = await createTenant();

    await expect(
      inTenant(id, (tx) =>
        seedProductCatalog(tx, {
          optionGroups: [],
          categories: [
            {
              name: 'C',
              products: [{ name: 'P', variants: [{ name: 'V', priceCents: 1 }], groups: ['Nada'] }],
            },
          ],
        }),
      ),
    ).rejects.toThrow('unknown group "Nada"');
    await expect(rowCounts(id)).resolves.toMatchObject({ productCategories: 0, products: 0 });
  });
});
