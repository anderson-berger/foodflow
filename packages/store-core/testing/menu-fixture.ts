// O cardápio novo (spec 013) no formato do GET .../menu: a pizzaria do catalog-fixture e os
// produtos do product-fixture, num só PublicMenu. Para variar uma regra, o teste faz structuredClone.
import type { PublicMenu } from '@foodflow/contracts';

const uuid = (n: number) => `00000000-0000-7000-a000-${String(n).padStart(12, '0')}`;

export const MENU_ID = {
  pizzaGrid: uuid(1),
  pequena: uuid(2),
  media: uuid(3),
  grande: uuid(4),
  gigante: uuid(5),
  catSalgadas: uuid(11),
  catDoces: uuid(12),
  catBebidas: uuid(13),
  catLanches: uuid(14),
  catCombos: uuid(15),
  calabresa: uuid(21),
  margherita: uuid(22),
  portuguesa: uuid(23),
  frango: uuid(24),
  quatroQueijos: uuid(25),
  parma: uuid(26),
  chocolate: uuid(27),
  romeu: uuid(28),
  coca: uuid(29),
  xBacon: uuid(30),
  combo: uuid(31),
  cocaLata: uuid(41),
  coca2l: uuid(42),
  xBaconUnico: uuid(43),
  comboUnico: uuid(44),
  bordaGroup: uuid(51),
  extrasGroup: uuid(52),
  pontoGroup: uuid(53),
  addonsGroup: uuid(54),
  bebidaGroup: uuid(55),
  semBorda: uuid(61),
  catupiry: uuid(62),
  cheddarBorda: uuid(63),
  bacon: uuid(64),
  azeitona: uuid(65),
  malPassado: uuid(66),
  aoPonto: uuid(67),
  cheddar: uuid(68),
  ovo: uuid(69),
  comboLata: uuid(70),
  combo2l: uuid(71),
  missing: uuid(99),
} as const;

const I = MENU_ID;

/** Preços em centavos de Pequena, Média, Grande e Gigante. */
const bySize = (small: number, medium: number, large: number, giant: number) => [
  { sizeId: I.pequena, priceCents: small },
  { sizeId: I.media, priceCents: medium },
  { sizeId: I.grande, priceCents: large },
  { sizeId: I.gigante, priceCents: giant },
];

const TRADICIONAL = bySize(3490, 4990, 6490, 7990);
const ESPECIAL = bySize(3990, 5790, 7490, 8990);
const DOCE = bySize(3290, 4590, 5990, 7290);

type Product = PublicMenu['categories'][number]['products'][number];

const product = (id: string, name: string, extra: Partial<Product> = {}): Product => ({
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

const sized = (id: string, name: string, prices: ReturnType<typeof bySize>) => ({
  id,
  name,
  priceCents: null,
  prices,
  productId: null,
  variantId: null,
  soldOut: false,
});

export const DEMO_MENU: PublicMenu = {
  grids: [
    {
      id: I.pizzaGrid,
      name: 'Pizza',
      partLabel: 'sabor',
      partLabelPlural: 'sabores',
      pricingRule: 'highest',
      fractionOptionPricing: 'full',
      allowMixedCategories: true,
      sizes: [
        { id: I.pequena, name: 'Pequena', diameterCm: 25, slices: 4, maxParts: 1 },
        { id: I.media, name: 'Média', diameterCm: 30, slices: 6, maxParts: 2 },
        { id: I.grande, name: 'Grande', diameterCm: 35, slices: 8, maxParts: 3 },
        { id: I.gigante, name: 'Gigante', diameterCm: 40, slices: 12, maxParts: 4 },
      ],
    },
  ],
  categories: [
    {
      id: I.catSalgadas,
      name: 'Salgadas',
      gridId: I.pizzaGrid,
      optionGroupIds: [I.bordaGroup, I.extrasGroup],
      products: [
        product(I.calabresa, 'Calabresa', { prices: TRADICIONAL }),
        product(I.margherita, 'Margherita', { prices: TRADICIONAL }),
        product(I.portuguesa, 'Portuguesa', { prices: TRADICIONAL }),
        product(I.frango, 'Frango com catupiry', { prices: TRADICIONAL }),
        product(I.quatroQueijos, 'Quatro queijos', { prices: ESPECIAL }),
        product(I.parma, 'Parma e rúcula', { prices: ESPECIAL }),
      ],
    },
    {
      id: I.catDoces,
      name: 'Doces',
      gridId: I.pizzaGrid,
      optionGroupIds: [I.bordaGroup, I.extrasGroup],
      products: [
        product(I.chocolate, 'Chocolate com morango', { prices: DOCE }),
        product(I.romeu, 'Romeu e Julieta', { prices: DOCE }),
      ],
    },
    {
      id: I.catBebidas,
      name: 'Bebidas',
      gridId: null,
      optionGroupIds: [],
      products: [
        product(I.coca, 'Coca-Cola', {
          variants: [variant(I.cocaLata, '350 ml', 600), variant(I.coca2l, '2 L', 1400)],
        }),
      ],
    },
    {
      id: I.catLanches,
      name: 'Lanches',
      gridId: null,
      optionGroupIds: [],
      products: [
        product(I.xBacon, 'X-Bacon', {
          variants: [variant(I.xBaconUnico, 'Único', 3200)],
          optionGroupIds: [I.pontoGroup, I.addonsGroup],
        }),
      ],
    },
    {
      id: I.catCombos,
      name: 'Combos',
      gridId: null,
      optionGroupIds: [],
      products: [
        product(I.combo, 'Combo X-Burger', {
          variants: [variant(I.comboUnico, 'Único', 3800)],
          optionGroupIds: [I.bebidaGroup],
        }),
      ],
    },
  ],
  optionGroups: [
    {
      id: I.bordaGroup,
      name: 'Borda',
      minSelect: 1,
      maxSelect: 1,
      gridId: I.pizzaGrid,
      allowPerPart: false,
      items: [
        sized(I.semBorda, 'Sem borda recheada', bySize(0, 0, 0, 0)),
        sized(I.catupiry, 'Catupiry', bySize(600, 800, 1000, 1200)),
        sized(I.cheddarBorda, 'Cheddar', bySize(600, 800, 1000, 1200)),
      ],
    },
    {
      id: I.extrasGroup,
      name: 'Adicionais',
      minSelect: 0,
      maxSelect: 3,
      gridId: I.pizzaGrid,
      allowPerPart: true,
      items: [
        sized(I.bacon, 'Bacon', bySize(500, 600, 800, 1000)),
        sized(I.azeitona, 'Azeitona preta', bySize(300, 400, 500, 600)),
      ],
    },
    {
      id: I.pontoGroup,
      name: 'Ponto da carne',
      minSelect: 1,
      maxSelect: 1,
      gridId: null,
      allowPerPart: false,
      items: [flat(I.malPassado, 'Mal passado', 0), flat(I.aoPonto, 'Ao ponto', 0)],
    },
    {
      id: I.addonsGroup,
      name: 'Adicionais do lanche',
      minSelect: 0,
      maxSelect: 2,
      gridId: null,
      allowPerPart: false,
      items: [flat(I.cheddar, 'Cheddar', 400), flat(I.ovo, 'Ovo', 300)],
    },
    {
      id: I.bebidaGroup,
      name: 'Escolha a bebida',
      minSelect: 1,
      maxSelect: 1,
      gridId: null,
      allowPerPart: false,
      items: [
        { ...flat(I.comboLata, 'Coca-Cola 350 ml', 0), productId: I.coca, variantId: I.cocaLata },
        { ...flat(I.combo2l, 'Coca-Cola 2 L', 800), productId: I.coca, variantId: I.coca2l },
      ],
    },
  ],
};
