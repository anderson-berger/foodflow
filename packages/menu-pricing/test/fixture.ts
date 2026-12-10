// Cardápio dos testes: traduz os fixtures da 001 (seção 7) e da 004 (seção 14.1) e soma o combo.
import type { PublicMenu } from '@foodflow/contracts';

const uuid = (n: number) => `00000000-0000-7000-8000-${String(n).padStart(12, '0')}`;

export const ID = {
  pizzaGrid: uuid(1),
  medium: uuid(2),
  large: uuid(3),
  catSavory: uuid(11),
  catSweet: uuid(12),
  catDrinks: uuid(13),
  catBurgers: uuid(14),
  catCombos: uuid(15),
  calabresa: uuid(21),
  margherita: uuid(22),
  fourCheese: uuid(23),
  chocolate: uuid(24),
  coke: uuid(25),
  xBacon: uuid(26),
  combo: uuid(27),
  cokeCan: uuid(31),
  coke2l: uuid(32),
  xBaconOnly: uuid(33),
  comboOnly: uuid(34),
  crustGroup: uuid(41),
  extrasGroup: uuid(42),
  addonsGroup: uuid(43),
  drinkGroup: uuid(44),
  noCrust: uuid(51),
  catupiry: uuid(52),
  bacon: uuid(53),
  cheddar: uuid(54),
  egg: uuid(55),
  comboCan: uuid(56),
  combo2l: uuid(57),
  missing: uuid(99),
} as const;

const prices = (medium: number, large: number) => [
  { sizeId: ID.medium, priceCents: medium },
  { sizeId: ID.large, priceCents: large },
];

const product = (
  id: string,
  name: string,
  extra: Partial<PublicMenu['categories'][number]['products'][number]> = {},
) => ({
  id,
  name,
  description: '',
  ingredients: [],
  color: null,
  featured: false,
  photoUrl: null,
  soldOut: false,
  prices: [],
  variants: [],
  optionGroupIds: [],
  ...extra,
});

const variant = (id: string, name: string, priceCents: number) => ({
  id,
  name,
  priceCents,
  soldOut: false,
});

const flat = (id: string, name: string, priceCents: number) => ({
  id,
  name,
  priceCents,
  prices: [],
  productId: null,
  variantId: null,
  soldOut: false,
});

const sized = (id: string, name: string, medium: number, large: number) => ({
  id,
  name,
  priceCents: null,
  prices: prices(medium, large),
  productId: null,
  variantId: null,
  soldOut: false,
});

export const MENU: PublicMenu = {
  grids: [
    {
      id: ID.pizzaGrid,
      name: 'Pizza',
      partLabel: 'sabor',
      partLabelPlural: 'sabores',
      pricingRule: 'highest',
      fractionOptionPricing: 'full',
      allowMixedCategories: true,
      sizes: [
        { id: ID.medium, name: 'Média', diameterCm: null, slices: 6, maxParts: 2 },
        { id: ID.large, name: 'Grande', diameterCm: null, slices: 8, maxParts: 3 },
      ],
    },
  ],
  categories: [
    {
      id: ID.catSavory,
      name: 'Salgadas',
      gridId: ID.pizzaGrid,
      optionGroupIds: [ID.crustGroup, ID.extrasGroup],
      products: [
        product(ID.calabresa, 'Calabresa', { prices: prices(4990, 6490) }),
        product(ID.margherita, 'Margherita', { prices: prices(4990, 6490) }),
        product(ID.fourCheese, '4 Queijos', { prices: prices(5790, 7490) }),
      ],
    },
    {
      id: ID.catSweet,
      name: 'Doces',
      gridId: ID.pizzaGrid,
      optionGroupIds: [ID.crustGroup],
      products: [product(ID.chocolate, 'Chocolate', { prices: prices(4990, 6490) })],
    },
    {
      id: ID.catDrinks,
      name: 'Bebidas',
      gridId: null,
      optionGroupIds: [],
      products: [
        product(ID.coke, 'Coca-Cola', {
          variants: [variant(ID.cokeCan, '350 ml', 600), variant(ID.coke2l, '2 L', 1400)],
        }),
      ],
    },
    {
      id: ID.catBurgers,
      name: 'Lanches',
      gridId: null,
      optionGroupIds: [],
      products: [
        product(ID.xBacon, 'X-Bacon', {
          variants: [variant(ID.xBaconOnly, 'Único', 3200)],
          optionGroupIds: [ID.addonsGroup],
        }),
      ],
    },
    {
      id: ID.catCombos,
      name: 'Combos',
      gridId: null,
      optionGroupIds: [],
      products: [
        product(ID.combo, 'Combo X-Burger', {
          variants: [variant(ID.comboOnly, 'Único', 3800)],
          optionGroupIds: [ID.drinkGroup],
        }),
      ],
    },
  ],
  optionGroups: [
    {
      id: ID.crustGroup,
      name: 'Borda',
      minSelect: 1,
      maxSelect: 1,
      gridId: ID.pizzaGrid,
      allowPerPart: false,
      items: [sized(ID.noCrust, 'Sem borda', 0, 0), sized(ID.catupiry, 'Catupiry', 800, 1000)],
    },
    {
      id: ID.extrasGroup,
      name: 'Adicionais',
      minSelect: 0,
      maxSelect: 5,
      gridId: ID.pizzaGrid,
      allowPerPart: true,
      items: [sized(ID.bacon, 'Bacon', 600, 800)],
    },
    {
      id: ID.addonsGroup,
      name: 'Adicionais do lanche',
      minSelect: 0,
      maxSelect: 2,
      gridId: null,
      allowPerPart: false,
      items: [flat(ID.cheddar, 'Cheddar', 400), flat(ID.egg, 'Ovo', 300)],
    },
    {
      id: ID.drinkGroup,
      name: 'Escolha a bebida',
      minSelect: 1,
      maxSelect: 1,
      gridId: null,
      allowPerPart: false,
      items: [
        {
          ...flat(ID.comboCan, 'Coca-Cola 350 ml', 0),
          productId: ID.coke,
          variantId: ID.cokeCan,
        },
        {
          ...flat(ID.combo2l, 'Coca-Cola 2 L', 800),
          productId: ID.coke,
          variantId: ID.coke2l,
        },
      ],
    },
  ],
};
