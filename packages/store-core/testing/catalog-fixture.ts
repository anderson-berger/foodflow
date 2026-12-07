// O cardápio da spec 001 (7.1) no formato do GET .../pizza/catalog, e a loja do Forno Alto.
// Para variar uma regra, o teste faz structuredClone e altera a cópia.
import { DEFAULT_THEME, type PublicPizzaCatalog, type PublicStore } from '@foodflow/contracts';

const uuid = (n: number) => `00000000-0000-7000-8000-${String(n).padStart(12, '0')}`;

export const SIZE = { pequena: uuid(1), media: uuid(2), grande: uuid(3), gigante: uuid(4) };

export const TIER = { tradicional: uuid(11), especial: uuid(12), doce: uuid(13) };

export const FLAVOR = {
  calabresa: uuid(21),
  margherita: uuid(22),
  portuguesa: uuid(23),
  frangoComCatupiry: uuid(24),
  quatroQueijos: uuid(25),
  parmaERucula: uuid(26),
  chocolateComMorango: uuid(27),
  romeuEJulieta: uuid(28),
};

export const GROUP = { borda: uuid(31), adicionais: uuid(32) };

export const ITEM = {
  semBorda: uuid(41),
  catupiry: uuid(42),
  cheddar: uuid(43),
  bacon: uuid(44),
  azeitona: uuid(45),
};

/** Preços em centavos de Pequena, Média, Grande e Gigante. */
const bySize = (small: number, medium: number, large: number, giant: number) => [
  { sizeId: SIZE.pequena, priceCents: small },
  { sizeId: SIZE.media, priceCents: medium },
  { sizeId: SIZE.grande, priceCents: large },
  { sizeId: SIZE.gigante, priceCents: giant },
];

export const DEMO_CATALOG: PublicPizzaCatalog = {
  settings: {
    pricingRule: 'highest',
    fractionOptionPricing: 'full',
    allowMixedCategories: true,
  },
  sizes: [
    { id: SIZE.pequena, name: 'Pequena', diameterCm: 25, slices: 4, maxFlavors: 1 },
    { id: SIZE.media, name: 'Média', diameterCm: 30, slices: 6, maxFlavors: 2 },
    { id: SIZE.grande, name: 'Grande', diameterCm: 35, slices: 8, maxFlavors: 3 },
    { id: SIZE.gigante, name: 'Gigante', diameterCm: 40, slices: 12, maxFlavors: 4 },
  ],
  tiers: [
    { id: TIER.tradicional, name: 'Tradicional', prices: bySize(3490, 4990, 6490, 7990) },
    { id: TIER.especial, name: 'Especial', prices: bySize(3990, 5790, 7490, 8990) },
    { id: TIER.doce, name: 'Doce', prices: bySize(3290, 4590, 5990, 7290) },
  ],
  flavors: [
    {
      id: FLAVOR.calabresa,
      name: 'Calabresa',
      description: 'Calabresa fatiada, cebola roxa e orégano',
      category: 'savory',
      tierId: TIER.tradicional,
      color: '#b45309',
      featured: false,
      photoUrl: null,
      soldOut: false,
    },
    {
      id: FLAVOR.margherita,
      name: 'Margherita',
      description: 'Tomate, mussarela de búfala e manjericão',
      category: 'savory',
      tierId: TIER.tradicional,
      color: '#dc2626',
      featured: false,
      photoUrl: null,
      soldOut: false,
    },
    {
      id: FLAVOR.portuguesa,
      name: 'Portuguesa',
      description: 'Presunto, ovo, cebola, ervilha e azeitona',
      category: 'savory',
      tierId: TIER.tradicional,
      color: '#65a30d',
      featured: false,
      photoUrl: null,
      soldOut: false,
    },
    {
      id: FLAVOR.frangoComCatupiry,
      name: 'Frango com catupiry',
      description: 'Frango desfiado temperado e catupiry',
      category: 'savory',
      tierId: TIER.tradicional,
      color: '#f59e0b',
      featured: false,
      photoUrl: null,
      soldOut: false,
    },
    {
      id: FLAVOR.quatroQueijos,
      name: 'Quatro queijos',
      description: 'Mussarela, provolone, parmesão e gorgonzola',
      category: 'savory',
      tierId: TIER.especial,
      color: '#ca8a04',
      featured: false,
      photoUrl: null,
      soldOut: false,
    },
    {
      id: FLAVOR.parmaERucula,
      name: 'Parma e rúcula',
      description: 'Presunto parma, rúcula e lascas de parmesão',
      category: 'savory',
      tierId: TIER.especial,
      color: '#a3195b',
      featured: false,
      photoUrl: null,
      soldOut: false,
    },
    {
      id: FLAVOR.chocolateComMorango,
      name: 'Chocolate com morango',
      description: 'Chocolate ao leite e morangos frescos',
      category: 'sweet',
      tierId: TIER.doce,
      color: '#78350f',
      featured: false,
      photoUrl: null,
      soldOut: false,
    },
    {
      id: FLAVOR.romeuEJulieta,
      name: 'Romeu e Julieta',
      description: 'Goiabada cascão e queijo minas',
      category: 'sweet',
      tierId: TIER.doce,
      color: '#be123c',
      featured: false,
      photoUrl: null,
      soldOut: false,
    },
  ],
  optionGroups: [
    {
      id: GROUP.borda,
      name: 'Borda',
      minSelect: 1,
      maxSelect: 1,
      allowPerFraction: false,
      items: [
        {
          id: ITEM.semBorda,
          name: 'Sem borda recheada',
          prices: bySize(0, 0, 0, 0),
          soldOut: false,
        },
        {
          id: ITEM.catupiry,
          name: 'Catupiry',
          prices: bySize(600, 800, 1000, 1200),
          soldOut: false,
        },
        { id: ITEM.cheddar, name: 'Cheddar', prices: bySize(600, 800, 1000, 1200), soldOut: false },
      ],
    },
    {
      id: GROUP.adicionais,
      name: 'Adicionais',
      minSelect: 0,
      maxSelect: 3,
      allowPerFraction: true,
      items: [
        { id: ITEM.bacon, name: 'Bacon', prices: bySize(500, 600, 800, 1000), soldOut: false },
        {
          id: ITEM.azeitona,
          name: 'Azeitona preta',
          prices: bySize(300, 400, 500, 600),
          soldOut: false,
        },
      ],
    },
  ],
};

export const FORNO_ALTO_STORE: PublicStore = {
  storeName: 'Forno Alto',
  appearance: { theme: DEFAULT_THEME, logoUrl: null, coverUrl: null },
  featuredCoupon: null,
  units: [
    {
      id: uuid(91),
      name: 'Matriz',
      phone: null,
      addressLine: null,
      isOpen: true,
      status: { open: true, paused: false, closesAt: null, opensAt: null },
      week: [],
      delivery: { mode: 'off', feeCents: null, neighborhoods: [], minutes: null },
      pickup: { enabled: false, minutes: null },
      minOrderCents: 0,
      payments: { cash: false, pix: false, credit: false, debit: false, mealVoucher: false },
    },
  ],
};
