// Um cardápio novo (spec 013) para os testes da lista e do formulário do produto.
import type {
  MenuCategory,
  MenuGrid,
  MenuIngredient,
  MenuOptionGroup,
  MenuProduct,
  MenuSize,
  MenuTier,
  MenuVariant,
  StaffMenu,
} from '@foodflow/contracts';

export const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const stamps = { createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' };
const available = { soldOut: false } as MenuProduct['availability'];

/** ids: tamanhos 10 (Broto, inativo, 1 parte), 11 (Média, 2), 12 (Grande, 3); grade 1. */
export const size = (n: number, extra: Partial<MenuSize> = {}): MenuSize => ({
  id: id(n),
  gridId: id(1),
  name: `Tamanho ${n}`,
  diameterCm: null,
  slices: null,
  maxParts: 2,
  sort: n,
  active: true,
  version: 1,
  ...stamps,
  ...extra,
});

export const grid = (extra: Partial<MenuGrid> = {}): MenuGrid => ({
  id: id(1),
  name: 'Pizza',
  partLabel: 'sabor',
  partLabelPlural: 'sabores',
  pricingRule: 'highest',
  fractionOptionPricing: 'full',
  allowMixedCategories: true,
  sort: 1,
  sizes: [
    size(10, { name: 'Broto', maxParts: 1, active: false }),
    size(11, { name: 'Média' }),
    size(12, { name: 'Grande', maxParts: 3 }),
  ],
  version: 1,
  ...stamps,
  ...extra,
});

export const tier = (n: number, name: string, prices: [number, number]): MenuTier => ({
  id: id(n),
  gridId: id(1),
  name,
  sort: n,
  prices: [
    { sizeId: id(11), priceCents: prices[0] },
    { sizeId: id(12), priceCents: prices[1] },
  ],
  version: 1,
  ...stamps,
});

export const category = (n: number, extra: Partial<MenuCategory> = {}): MenuCategory => ({
  id: id(n),
  name: `Categoria ${n}`,
  gridId: null,
  sort: n,
  active: true,
  optionGroupIds: [],
  version: 1,
  ...stamps,
  ...extra,
});

export const variant = (n: number, extra: Partial<MenuVariant> = {}): MenuVariant => ({
  id: id(n),
  productId: id(200),
  name: `Variação ${n}`,
  priceCents: 600,
  sort: n,
  active: true,
  availability: available,
  version: 2,
  ...stamps,
  ...extra,
});

export const product = (n: number, extra: Partial<MenuProduct> = {}): MenuProduct => ({
  id: id(n),
  categoryId: id(21),
  name: `Produto ${n}`,
  description: '',
  color: null,
  featured: false,
  active: true,
  availability: available,
  photoUrl: null,
  tierId: null,
  prices: [],
  variants: [],
  ingredientIds: [],
  optionGroupIds: [],
  version: 3,
  ...stamps,
  ...extra,
});

export const ingredient = (n: number, name: string): MenuIngredient => ({
  id: id(n),
  name,
  version: 1,
  ...stamps,
});

export const optionGroup = (n: number, extra: Partial<MenuOptionGroup> = {}): MenuOptionGroup => ({
  id: id(n),
  name: `Grupo ${n}`,
  minSelect: 0,
  maxSelect: 1,
  gridId: null,
  allowPerPart: false,
  sort: n,
  active: true,
  items: [],
  version: 1,
  ...stamps,
  ...extra,
});

/**
 * Categorias: 21 Salgadas (grade), 22 Doces (grade), 23 Bebidas (sem grade), 24 Combos (sem grade),
 * 25 Grade 2 (outra grade, id 2). Sem produtos: cada teste põe os seus.
 */
export const staffMenu = (extra: Partial<StaffMenu> = {}): StaffMenu => ({
  grids: [grid(), grid({ id: id(2), name: 'Calzone', sizes: [] })],
  tiers: [tier(30, 'Tradicional', [4000, 5000]), tier(31, 'Especial', [5000, 5900])],
  categories: [
    category(21, { name: 'Salgadas', gridId: id(1), optionGroupIds: [id(50)] }),
    category(22, { name: 'Doces', gridId: id(1), active: false }),
    category(23, { name: 'Bebidas' }),
    category(24, { name: 'Combos' }),
    category(25, { name: 'Calzones', gridId: id(2) }),
  ],
  products: [],
  ingredients: [ingredient(40, 'Mussarela'), ingredient(41, 'Calabresa'), ingredient(42, 'Cebola')],
  optionGroups: [
    optionGroup(50, { name: 'Borda', gridId: id(1) }),
    optionGroup(51, { name: 'Calda extra' }),
    optionGroup(52, {
      name: 'Escolha a bebida',
      items: [
        {
          id: id(60),
          groupId: id(52),
          name: null,
          priceCents: 0,
          prices: [],
          variantId: id(70),
          sort: 1,
          active: true,
          availability: available,
          version: 1,
          ...stamps,
        },
      ],
    }),
  ],
  ...extra,
});
