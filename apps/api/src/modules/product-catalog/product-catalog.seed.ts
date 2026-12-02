// Seed do catálogo de produtos (spec 004, 12). As referências a grupos são por nome;
// os ids são gerados aqui.
import type { TenantTx } from '../../platform/db/with-tenant.js';
import { newId } from '../../platform/ids.js';
import { hasCategories, insertProductCatalog } from './product-catalog.repository.js';

export interface ProductCatalogSeed {
  categories: {
    name: string;
    active?: boolean;
    products: {
      name: string;
      description?: string;
      featured?: boolean;
      active?: boolean;
      variants: { name: string; priceCents: number; active?: boolean }[];
      groups?: string[]; // nomes de optionGroups, na ordem do produto
    }[];
  }[];
  optionGroups: {
    name: string;
    minSelect: number;
    maxSelect: number;
    active?: boolean;
    items: { name: string; priceCents: number; active?: boolean }[];
  }[];
}

/** O cardápio de demonstração (spec 004, 12). A ordem dos itens é a ordem de exibição. */
export const DEMO_PRODUCT_SEED: ProductCatalogSeed = {
  categories: [
    {
      name: 'Refrigerantes',
      products: [
        {
          name: 'Coca-Cola',
          featured: true,
          variants: [
            { name: 'Lata 350 ml', priceCents: 600 },
            { name: '2 L', priceCents: 1400 },
          ],
        },
        {
          name: 'Guaraná',
          variants: [
            { name: 'Lata 350 ml', priceCents: 550 },
            { name: '2 L', priceCents: 1200 },
          ],
        },
      ],
    },
    {
      name: 'Sobremesas',
      products: [
        {
          name: 'Pudim',
          variants: [{ name: 'Fatia', priceCents: 1200 }],
          groups: ['Calda extra'],
        },
      ],
    },
  ],
  optionGroups: [
    {
      name: 'Calda extra',
      minSelect: 0,
      maxSelect: 1,
      items: [
        { name: 'Chocolate', priceCents: 200 },
        { name: 'Caramelo', priceCents: 200 },
      ],
    },
  ],
};

/**
 * O sort de cada linha é o índice do item na lista que o contém. Não faz nada se o tenant já
 * tem categoria; devolve se gravou.
 */
export async function seedProductCatalog(tx: TenantTx, data: ProductCatalogSeed): Promise<boolean> {
  if (await hasCategories(tx)) return false;

  const groups = data.optionGroups.map((group, sort) => ({ id: newId(), sort, ...group }));
  const groupIds = new Map(groups.map((group) => [group.name, group.id]));
  const groupIdOf = (name: string): string => {
    const id = groupIds.get(name);
    if (!id) throw new Error(`product seed: unknown group "${name}"`);
    return id;
  };

  const categories = data.categories.map((category, sort) => ({
    id: newId(),
    sort,
    ...category,
  }));
  const products = categories.flatMap((category) =>
    category.products.map((product, sort) => ({
      id: newId(),
      categoryId: category.id,
      sort,
      ...product,
    })),
  );

  await insertProductCatalog(tx, {
    categories: categories.map(({ id, name, active, sort }) => ({
      id,
      name,
      active: active ?? true,
      sort,
    })),
    optionGroups: groups.map(({ id, name, minSelect, maxSelect, active, sort }) => ({
      id,
      name,
      minSelect,
      maxSelect,
      active: active ?? true,
      sort,
    })),
    products: products.map((product) => ({
      id: product.id,
      categoryId: product.categoryId,
      name: product.name,
      description: product.description ?? '',
      featured: product.featured ?? false,
      active: product.active ?? true,
      sort: product.sort,
    })),
    variants: products.flatMap((product) =>
      product.variants.map((variant, sort) => ({
        id: newId(),
        productId: product.id,
        name: variant.name,
        priceCents: variant.priceCents,
        active: variant.active ?? true,
        sort,
      })),
    ),
    optionItems: groups.flatMap((group) =>
      group.items.map((item, sort) => ({
        id: newId(),
        groupId: group.id,
        name: item.name,
        priceCents: item.priceCents,
        active: item.active ?? true,
        sort,
      })),
    ),
    links: products.flatMap((product) =>
      (product.groups ?? []).map((name, sort) => ({
        productId: product.id,
        groupId: groupIdOf(name),
        sort,
      })),
    ),
  });
  return true;
}
