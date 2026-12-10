// Seed do cardápio novo (spec 013, seção 10). As referências são por nome; os ids são gerados
// aqui. Faz inserts diretos: o repositório do admin é de outra tarefa.
import type { FractionOptionPricing, PricingRule } from '@foodflow/contracts';
import type { TenantTx } from '../../platform/db/with-tenant.js';
import { newId } from '../../platform/ids.js';

/** Preço em centavos por nome de tamanho. */
type PricesBySize = Record<string, number>;

export interface MenuSeed {
  grids: {
    name: string;
    partLabel: string;
    partLabelPlural: string;
    pricingRule?: PricingRule;
    fractionOptionPricing?: FractionOptionPricing;
    allowMixedCategories?: boolean;
    sizes: {
      name: string;
      diameterCm?: number;
      slices?: number;
      maxParts: number;
      active?: boolean;
    }[];
    tiers: { name: string; prices: PricesBySize }[];
  }[];
  categories: {
    name: string;
    grid?: string; // nome da grade
    active?: boolean;
    groups?: string[]; // nomes de grupos, na ordem da ligação
    products: {
      name: string;
      description?: string;
      color?: string;
      featured?: boolean;
      active?: boolean;
      ingredients?: string[]; // na ordem de exibição
      tier?: string; // faixa da grade
      prices?: PricesBySize; // preço próprio por tamanho
      variants?: { name: string; priceCents: number; active?: boolean }[];
      groups?: string[];
    }[];
  }[];
  optionGroups: {
    name: string;
    minSelect: number;
    maxSelect: number;
    grid?: string;
    allowPerPart?: boolean;
    active?: boolean;
    items: (
      | { name: string; priceCents?: number; prices?: PricesBySize; active?: boolean }
      // Opção de combo: aponta para a variação de outro produto; o preço é o acréscimo.
      | { product: string; variant: string; priceCents: number; active?: boolean }
    )[];
  }[];
}

/** Preços em centavos de Pequena, Média, Grande e Gigante. */
const bySize = (small: number, medium: number, large: number, giant: number): PricesBySize => ({
  Pequena: small,
  Média: medium,
  Grande: large,
  Gigante: giant,
});

const TRADITIONAL = bySize(3490, 4990, 6490, 7990);

/** O cardápio de demonstração (seção 10). A ordem dos itens é a ordem de exibição. */
export const DEMO_MENU_SEED: MenuSeed = {
  grids: [
    {
      name: 'Pizza',
      partLabel: 'sabor',
      partLabelPlural: 'sabores',
      sizes: [
        { name: 'Pequena', diameterCm: 25, slices: 4, maxParts: 1 },
        { name: 'Média', diameterCm: 30, slices: 6, maxParts: 2 },
        { name: 'Grande', diameterCm: 35, slices: 8, maxParts: 3 },
        { name: 'Gigante', diameterCm: 40, slices: 12, maxParts: 4 },
      ],
      tiers: [
        { name: 'Tradicional', prices: TRADITIONAL },
        { name: 'Especial', prices: bySize(3990, 5790, 7490, 8990) },
        { name: 'Doce', prices: bySize(3290, 4590, 5990, 7290) },
      ],
    },
  ],
  categories: [
    {
      name: 'Pizzas salgadas',
      grid: 'Pizza',
      groups: ['Borda', 'Adicionais'],
      products: [
        {
          name: 'Calabresa',
          color: '#b45309',
          featured: true,
          description: 'Calabresa fatiada, cebola roxa e orégano',
          ingredients: ['Calabresa', 'Cebola roxa', 'Orégano'],
          prices: TRADITIONAL,
        },
        {
          name: 'Margherita',
          color: '#dc2626',
          description: 'Tomate, mussarela de búfala e manjericão',
          ingredients: ['Tomate', 'Mussarela de búfala', 'Manjericão'],
          prices: TRADITIONAL,
        },
        {
          name: 'Portuguesa',
          color: '#65a30d',
          description: 'Presunto, ovo, cebola, ervilha e azeitona',
          ingredients: ['Presunto', 'Ovo', 'Cebola', 'Ervilha', 'Azeitona'],
          tier: 'Tradicional',
        },
        {
          name: 'Frango com catupiry',
          color: '#f59e0b',
          description: 'Frango desfiado temperado e catupiry',
          ingredients: ['Frango desfiado', 'Catupiry'],
          tier: 'Tradicional',
        },
        {
          name: 'Quatro queijos',
          color: '#ca8a04',
          description: 'Mussarela, provolone, parmesão e gorgonzola',
          ingredients: ['Mussarela', 'Provolone', 'Parmesão', 'Gorgonzola'],
          tier: 'Especial',
        },
        {
          name: 'Parma e rúcula',
          color: '#a3195b',
          description: 'Presunto parma, rúcula e lascas de parmesão',
          ingredients: ['Presunto parma', 'Rúcula', 'Parmesão'],
          tier: 'Especial',
        },
      ],
    },
    {
      name: 'Pizzas doces',
      grid: 'Pizza',
      groups: ['Borda', 'Adicionais'],
      products: [
        {
          name: 'Chocolate com morango',
          color: '#78350f',
          description: 'Chocolate ao leite e morangos frescos',
          ingredients: ['Chocolate ao leite', 'Morango'],
          tier: 'Doce',
        },
        {
          name: 'Romeu e Julieta',
          color: '#be123c',
          description: 'Goiabada cascão e queijo minas',
          ingredients: ['Goiabada cascão', 'Queijo minas'],
          tier: 'Doce',
        },
      ],
    },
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
    {
      name: 'Combos',
      groups: ['Escolha a bebida'],
      products: [
        {
          name: 'Combo Calabresa',
          description: 'Pizza média de calabresa com uma bebida',
          variants: [{ name: 'Único', priceCents: 5990 }],
        },
      ],
    },
  ],
  optionGroups: [
    {
      name: 'Borda',
      minSelect: 1,
      maxSelect: 1,
      grid: 'Pizza',
      items: [
        { name: 'Sem borda recheada', prices: bySize(0, 0, 0, 0) },
        { name: 'Catupiry', prices: bySize(600, 800, 1000, 1200) },
        { name: 'Cheddar', prices: bySize(600, 800, 1000, 1200) },
      ],
    },
    {
      name: 'Adicionais',
      minSelect: 0,
      maxSelect: 3,
      grid: 'Pizza',
      allowPerPart: true,
      items: [
        { name: 'Bacon', prices: bySize(500, 600, 800, 1000) },
        { name: 'Azeitona preta', prices: bySize(300, 400, 500, 600) },
      ],
    },
    {
      name: 'Calda extra',
      minSelect: 0,
      maxSelect: 1,
      items: [
        { name: 'Chocolate', priceCents: 200 },
        { name: 'Caramelo', priceCents: 200 },
      ],
    },
    {
      name: 'Escolha a bebida',
      minSelect: 1,
      maxSelect: 1,
      items: [
        { product: 'Coca-Cola', variant: 'Lata 350 ml', priceCents: 0 },
        { product: 'Coca-Cola', variant: '2 L', priceCents: 800 },
      ],
    },
  ],
};

function idOf(ids: Map<string, string>, kind: string, name: string): string {
  const id = ids.get(name);
  // Erro de programação no seed.
  if (!id) throw new Error(`menu seed: unknown ${kind} "${name}"`);
  return id;
}

/**
 * O sort de cada linha é o índice do item na lista que o contém. Não faz nada se o tenant já
 * tem categoria; devolve se gravou.
 */
export async function seedMenu(tx: TenantTx, data: MenuSeed): Promise<boolean> {
  const existing = await tx
    .selectFrom('menuCategories')
    .select('id')
    .where('tenantId', '=', tx.tenantId)
    .limit(1)
    .executeTakeFirst();
  if (existing) return false;

  const tenantId = tx.tenantId;
  const insert = async <T extends object>(
    table: Parameters<typeof tx.insertInto>[0],
    rows: T[],
  ): Promise<void> => {
    // O insert do Kysely não aceita lista vazia.
    if (rows.length === 0) return;
    await tx
      .insertInto(table)
      // O tipo de cada linha é conferido onde ela é montada, abaixo.
      .values(rows.map((row) => ({ ...row, tenantId })))
      .execute();
  };

  // ── Grades, tamanhos e faixas ───────────────────────────────────
  const grids = data.grids.map((grid, sort) => ({ id: newId(), sort, ...grid }));
  const gridIds = new Map(grids.map((grid) => [grid.name, grid.id]));
  const sizeIdsByGrid = new Map<string, Map<string, string>>();
  const tierIdsByGrid = new Map<string, Map<string, string>>();
  const sizes: object[] = [];
  const tiers: object[] = [];
  const tierPrices: object[] = [];
  for (const grid of grids) {
    const sizeIds = new Map<string, string>();
    grid.sizes.forEach((size, sort) => {
      const id = newId();
      sizeIds.set(size.name, id);
      sizes.push({
        id,
        gridId: grid.id,
        name: size.name,
        diameterCm: size.diameterCm ?? null,
        slices: size.slices ?? null,
        maxParts: size.maxParts,
        // No banco o tamanho nasce inativo; no seed, o padrão é ativo.
        active: size.active ?? true,
        sort,
      });
    });
    const tierIds = new Map<string, string>();
    grid.tiers.forEach((tier, sort) => {
      const id = newId();
      tierIds.set(tier.name, id);
      tiers.push({ id, gridId: grid.id, name: tier.name, sort });
      for (const [sizeName, priceCents] of Object.entries(tier.prices)) {
        tierPrices.push({
          gridId: grid.id,
          tierId: id,
          sizeId: idOf(sizeIds, 'size', sizeName),
          priceCents,
        });
      }
    });
    sizeIdsByGrid.set(grid.name, sizeIds);
    tierIdsByGrid.set(grid.name, tierIds);
  }

  // ── Grupos (as opções de combo dependem das variações, mais abaixo) ──
  const groups = data.optionGroups.map((group, sort) => ({ id: newId(), sort, ...group }));
  const groupIds = new Map(groups.map((group) => [group.name, group.id]));

  // ── Categorias, produtos, variações e ingredientes ──────────────
  const categories = data.categories.map((category, sort) => ({ id: newId(), sort, ...category }));
  const ingredientIds = new Map<string, string>();
  const products: object[] = [];
  const productPrices: object[] = [];
  const variants: object[] = [];
  const productIngredients: object[] = [];
  const links: object[] = [];
  const variantIds = new Map<string, string>(); // "produto|variação"
  categories.forEach((category) => {
    category.groups?.forEach((name, sort) => {
      links.push({
        id: newId(),
        groupId: idOf(groupIds, 'group', name),
        categoryId: category.id,
        sort,
      });
    });
    category.products.forEach((product) => {
      const id = newId();
      let tierId: string | null = null;
      if (product.tier) {
        const grid = category.grid ?? '';
        tierId = idOf(tierIdsByGrid.get(grid) ?? new Map<string, string>(), 'tier', product.tier);
      }
      products.push({
        id,
        categoryId: category.id,
        name: product.name,
        description: product.description ?? '',
        color: product.color ?? null,
        tierId,
        featured: product.featured ?? false,
        active: product.active ?? true,
      });
      for (const [sizeName, priceCents] of Object.entries(product.prices ?? {})) {
        const sizeIds = sizeIdsByGrid.get(category.grid ?? '') ?? new Map<string, string>();
        productPrices.push({
          productId: id,
          sizeId: idOf(sizeIds, 'size', sizeName),
          priceCents,
        });
      }
      product.variants?.forEach((variant, order) => {
        const variantId = newId();
        variantIds.set(`${product.name}|${variant.name}`, variantId);
        variants.push({
          id: variantId,
          productId: id,
          name: variant.name,
          priceCents: variant.priceCents,
          active: variant.active ?? true,
          sort: order,
        });
      });
      product.ingredients?.forEach((name, order) => {
        let ingredientId = ingredientIds.get(name);
        if (!ingredientId) {
          ingredientId = newId();
          ingredientIds.set(name, ingredientId);
        }
        productIngredients.push({ productId: id, ingredientId, sort: order });
      });
      product.groups?.forEach((name, order) => {
        links.push({
          id: newId(),
          groupId: idOf(groupIds, 'group', name),
          productId: id,
          sort: order,
        });
      });
    });
  });
  // ── Opções ──────────────────────────────────────────────────────
  const items: object[] = [];
  const itemPrices: object[] = [];
  for (const group of groups) {
    const sizeIds = sizeIdsByGrid.get(group.grid ?? '') ?? new Map<string, string>();
    group.items.forEach((item, sort) => {
      const id = newId();
      if ('product' in item) {
        items.push({
          id,
          groupId: group.id,
          variantId: idOf(variantIds, 'variant', `${item.product}|${item.variant}`),
          priceCents: item.priceCents,
          active: item.active ?? true,
          sort,
        });
        return;
      }
      items.push({
        id,
        groupId: group.id,
        name: item.name,
        priceCents: item.priceCents ?? null,
        active: item.active ?? true,
        sort,
      });
      for (const [sizeName, priceCents] of Object.entries(item.prices ?? {})) {
        itemPrices.push({ itemId: id, sizeId: idOf(sizeIds, 'size', sizeName), priceCents });
      }
    });
  }

  // Na ordem das chaves estrangeiras.
  await insert(
    'menuSizeGrids',
    grids.map((grid) => ({
      id: grid.id,
      name: grid.name,
      partLabel: grid.partLabel,
      partLabelPlural: grid.partLabelPlural,
      pricingRule: grid.pricingRule ?? 'highest',
      fractionOptionPricing: grid.fractionOptionPricing ?? 'full',
      allowMixedCategories: grid.allowMixedCategories ?? true,
      sort: grid.sort,
    })),
  );
  await insert('menuSizes', sizes);
  await insert('menuTiers', tiers);
  await insert('menuTierPrices', tierPrices);
  await insert(
    'menuCategories',
    categories.map((category) => ({
      id: category.id,
      name: category.name,
      gridId: category.grid ? idOf(gridIds, 'grid', category.grid) : null,
      sort: category.sort,
      active: category.active ?? true,
    })),
  );
  await insert('menuProducts', products);
  await insert('menuProductPrices', productPrices);
  await insert('menuVariants', variants);
  await insert(
    'menuIngredients',
    [...ingredientIds].map(([name, id]) => ({ id, name })),
  );
  await insert('menuProductIngredients', productIngredients);
  await insert(
    'menuOptionGroups',
    groups.map((group) => ({
      id: group.id,
      name: group.name,
      minSelect: group.minSelect,
      maxSelect: group.maxSelect,
      gridId: group.grid ? idOf(gridIds, 'grid', group.grid) : null,
      allowPerPart: group.allowPerPart ?? false,
      active: group.active ?? true,
      sort: group.sort,
    })),
  );
  await insert('menuOptionItems', items);
  await insert('menuOptionItemPrices', itemPrices);
  await insert('menuOptionGroupLinks', links);
  return true;
}
