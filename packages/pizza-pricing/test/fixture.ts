// Catálogo dos testes P (spec 001, seção 7). Não é o seed de demonstração da 7.1.
import type { PublicPizzaCatalog } from '@foodflow/contracts';

const uuid = (n: number) => `00000000-0000-7000-8000-${String(n).padStart(12, '0')}`;

export const ID = {
  medium: uuid(1),
  large: uuid(2),
  traditional: uuid(11),
  special: uuid(12),
  calabresa: uuid(21),
  margherita: uuid(22),
  fourCheese: uuid(23),
  chocolate: uuid(24),
  crustGroup: uuid(31),
  extrasGroup: uuid(32),
  noCrust: uuid(41),
  catupiry: uuid(42),
  bacon: uuid(43),
  missing: uuid(99),
} as const;

const prices = (medium: number, large: number) => [
  { sizeId: ID.medium, priceCents: medium },
  { sizeId: ID.large, priceCents: large },
];

const flavor = (id: string, name: string, tierId: string, category: 'savory' | 'sweet') => ({
  id,
  name,
  description: '',
  category,
  tierId,
  color: null,
  featured: false,
  photoUrl: null,
  soldOut: false,
});

export const CATALOG: PublicPizzaCatalog = {
  settings: {
    pricingRule: 'highest',
    fractionOptionPricing: 'full',
    allowMixedCategories: true,
  },
  sizes: [
    { id: ID.medium, name: 'Média', diameterCm: null, slices: 6, maxFlavors: 2 },
    { id: ID.large, name: 'Grande', diameterCm: null, slices: 8, maxFlavors: 3 },
  ],
  tiers: [
    { id: ID.traditional, name: 'Tradicional', prices: prices(4990, 6490) },
    { id: ID.special, name: 'Especial', prices: prices(5790, 7490) },
  ],
  flavors: [
    flavor(ID.calabresa, 'Calabresa', ID.traditional, 'savory'),
    flavor(ID.margherita, 'Margherita', ID.traditional, 'savory'),
    flavor(ID.fourCheese, '4 Queijos', ID.special, 'savory'),
    flavor(ID.chocolate, 'Chocolate', ID.traditional, 'sweet'),
  ],
  optionGroups: [
    {
      id: ID.crustGroup,
      name: 'Borda',
      minSelect: 1,
      maxSelect: 1,
      allowPerFraction: false,
      items: [
        { id: ID.noCrust, name: 'Sem borda', prices: prices(0, 0), soldOut: false },
        { id: ID.catupiry, name: 'Catupiry', prices: prices(800, 1000), soldOut: false },
      ],
    },
    {
      id: ID.extrasGroup,
      name: 'Adicionais',
      minSelect: 0,
      maxSelect: 5,
      allowPerFraction: true,
      items: [{ id: ID.bacon, name: 'Bacon', prices: prices(600, 800), soldOut: false }],
    },
  ],
};
