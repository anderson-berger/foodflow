// Seed do catálogo de pizza. As referências são por nome; os ids são gerados aqui.
// Não confere a completude de preços (spec 001, 6.3): os testes montam catálogos incompletos.
import type { FractionOptionPricing, PizzaCategory, PricingRule } from '@foodflow/contracts';
import type { TenantTx } from '../../platform/db/with-tenant.js';
import { newId } from '../../platform/ids.js';
import { insertPizzaCatalog } from './pizza-catalog.repository.js';

/** Preço em centavos por nome de tamanho. */
type PricesBySize = Record<string, number>;

export interface PizzaCatalogSeed {
  settings?: Partial<{
    pricingRule: PricingRule;
    fractionOptionPricing: FractionOptionPricing;
    allowMixedCategories: boolean;
  }>;
  sizes: {
    name: string;
    slices: number;
    maxFlavors: number;
    diameterCm?: number;
    active?: boolean;
  }[];
  tiers: { name: string; prices: PricesBySize }[];
  flavors: {
    name: string;
    category: PizzaCategory;
    tier: string;
    description?: string;
    color?: string;
    featured?: boolean;
    active?: boolean;
  }[];
  optionGroups: {
    name: string;
    minSelect: number;
    maxSelect: number;
    allowPerFraction: boolean;
    active?: boolean;
    items: { name: string; prices: PricesBySize; active?: boolean }[];
  }[];
}

/** Preços em centavos de Pequena, Média, Grande e Gigante. */
const bySize = (small: number, medium: number, large: number, giant: number): PricesBySize => ({
  Pequena: small,
  Média: medium,
  Grande: large,
  Gigante: giant,
});

/** O cardápio de demonstração (spec 001, 7.1). A ordem dos itens é a ordem de exibição. */
export const DEMO_PIZZA_SEED: PizzaCatalogSeed = {
  sizes: [
    { name: 'Pequena', diameterCm: 25, slices: 4, maxFlavors: 1, active: true },
    { name: 'Média', diameterCm: 30, slices: 6, maxFlavors: 2, active: true },
    { name: 'Grande', diameterCm: 35, slices: 8, maxFlavors: 3, active: true },
    { name: 'Gigante', diameterCm: 40, slices: 12, maxFlavors: 4, active: true },
  ],
  tiers: [
    { name: 'Tradicional', prices: bySize(3490, 4990, 6490, 7990) },
    { name: 'Especial', prices: bySize(3990, 5790, 7490, 8990) },
    { name: 'Doce', prices: bySize(3290, 4590, 5990, 7290) },
  ],
  flavors: [
    {
      name: 'Calabresa',
      category: 'savory',
      tier: 'Tradicional',
      color: '#b45309',
      featured: true,
      description: 'Calabresa fatiada, cebola roxa e orégano',
    },
    {
      name: 'Margherita',
      category: 'savory',
      tier: 'Tradicional',
      color: '#dc2626',
      description: 'Tomate, mussarela de búfala e manjericão',
    },
    {
      name: 'Portuguesa',
      category: 'savory',
      tier: 'Tradicional',
      color: '#65a30d',
      description: 'Presunto, ovo, cebola, ervilha e azeitona',
    },
    {
      name: 'Frango com catupiry',
      category: 'savory',
      tier: 'Tradicional',
      color: '#f59e0b',
      description: 'Frango desfiado temperado e catupiry',
    },
    {
      name: 'Quatro queijos',
      category: 'savory',
      tier: 'Especial',
      color: '#ca8a04',
      description: 'Mussarela, provolone, parmesão e gorgonzola',
    },
    {
      name: 'Parma e rúcula',
      category: 'savory',
      tier: 'Especial',
      color: '#a3195b',
      description: 'Presunto parma, rúcula e lascas de parmesão',
    },
    {
      name: 'Chocolate com morango',
      category: 'sweet',
      tier: 'Doce',
      color: '#78350f',
      description: 'Chocolate ao leite e morangos frescos',
    },
    {
      name: 'Romeu e Julieta',
      category: 'sweet',
      tier: 'Doce',
      color: '#be123c',
      description: 'Goiabada cascão e queijo minas',
    },
  ],
  optionGroups: [
    {
      name: 'Borda',
      minSelect: 1,
      maxSelect: 1,
      allowPerFraction: false,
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
      allowPerFraction: true,
      items: [
        { name: 'Bacon', prices: bySize(500, 600, 800, 1000) },
        { name: 'Azeitona preta', prices: bySize(300, 400, 500, 600) },
      ],
    },
  ],
};

function idOf(ids: Map<string, string>, kind: string, name: string): string {
  const id = ids.get(name);
  // Erro de programação no seed.
  if (!id) throw new Error(`pizza seed: unknown ${kind} "${name}"`);
  return id;
}

/** O sort de cada linha é o índice do item na lista (no grupo, para as opções). */
export async function seedPizzaCatalog(tx: TenantTx, data: PizzaCatalogSeed): Promise<void> {
  const sizes = data.sizes.map((size, sort) => ({
    id: newId(),
    name: size.name,
    slices: size.slices,
    maxFlavors: size.maxFlavors,
    diameterCm: size.diameterCm ?? null,
    // No banco o tamanho nasce inativo; no seed, o padrão é ativo.
    active: size.active ?? true,
    sort,
  }));
  const sizeIds = new Map(sizes.map((size) => [size.name, size.id]));
  const priceRows = (prices: PricesBySize) =>
    Object.entries(prices).map(([size, priceCents]) => ({
      sizeId: idOf(sizeIds, 'size', size),
      priceCents,
    }));

  const tiers = data.tiers.map((tier, sort) => ({ id: newId(), sort, ...tier }));
  const tierIds = new Map(tiers.map((tier) => [tier.name, tier.id]));

  const groups = data.optionGroups.map((group, sort) => ({ id: newId(), sort, ...group }));
  const items = groups.flatMap((group) =>
    group.items.map((item, sort) => ({ id: newId(), groupId: group.id, sort, ...item })),
  );

  await insertPizzaCatalog(tx, {
    sizes,
    tiers: tiers.map(({ id, name, sort }) => ({ id, name, sort })),
    tierPrices: tiers.flatMap((tier) =>
      priceRows(tier.prices).map((price) => ({ tierId: tier.id, ...price })),
    ),
    flavors: data.flavors.map((flavor, sort) => ({
      id: newId(),
      name: flavor.name,
      category: flavor.category,
      tierId: idOf(tierIds, 'tier', flavor.tier),
      description: flavor.description ?? '',
      color: flavor.color ?? null,
      featured: flavor.featured ?? false,
      active: flavor.active ?? true,
      sort,
    })),
    optionGroups: groups.map((group) => ({
      id: group.id,
      name: group.name,
      minSelect: group.minSelect,
      maxSelect: group.maxSelect,
      allowPerFraction: group.allowPerFraction,
      active: group.active ?? true,
      sort: group.sort,
    })),
    optionItems: items.map(({ id, groupId, name, active, sort }) => ({
      id,
      groupId,
      name,
      active: active ?? true,
      sort,
    })),
    optionItemPrices: items.flatMap((item) =>
      priceRows(item.prices).map((price) => ({ itemId: item.id, ...price })),
    ),
    settings: data.settings && { ...data.settings },
  });
}
