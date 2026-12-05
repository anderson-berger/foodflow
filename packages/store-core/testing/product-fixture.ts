// O catálogo de produtos do seed (spec 004, seção 12), mais o X-Bacon com Ponto (1–1) e
// Adicionais (0–2), como o fixture da T02. Para variar uma regra, o teste faz structuredClone.
import type { PublicProductCatalog } from '@foodflow/contracts';

const uuid = (n: number) => `00000000-0000-7000-9000-${String(n).padStart(12, '0')}`;

export const PRODUCT_ID = {
  catDrinks: uuid(1),
  catDesserts: uuid(2),
  catBurgers: uuid(3),
  coke: uuid(11),
  guarana: uuid(12),
  pudding: uuid(13),
  xBacon: uuid(14),
  cokeCan: uuid(21),
  coke2l: uuid(22),
  guaranaCan: uuid(23),
  guarana2l: uuid(24),
  puddingSlice: uuid(25),
  xBaconOnly: uuid(26),
  syrupGroup: uuid(31),
  doneGroup: uuid(32),
  extrasGroup: uuid(33),
  chocolate: uuid(41),
  caramel: uuid(42),
  rare: uuid(43),
  medium: uuid(44),
  cheddar: uuid(45),
  egg: uuid(46),
  bacon: uuid(47),
} as const;

const variant = (id: string, name: string, priceCents: number) => ({
  id,
  name,
  priceCents,
  soldOut: false,
});

const product = (
  id: string,
  name: string,
  variants: ReturnType<typeof variant>[],
  optionGroupIds: string[],
  featured = false,
) => ({
  id,
  name,
  description: '',
  featured,
  photoUrl: null,
  soldOut: false,
  variants,
  optionGroupIds,
});

export const DEMO_PRODUCT_CATALOG: PublicProductCatalog = {
  categories: [
    {
      id: PRODUCT_ID.catDrinks,
      name: 'Refrigerantes',
      products: [
        product(
          PRODUCT_ID.coke,
          'Coca-Cola',
          [
            variant(PRODUCT_ID.cokeCan, 'Lata 350 ml', 600),
            variant(PRODUCT_ID.coke2l, '2 L', 1400),
          ],
          [],
          true,
        ),
        product(
          PRODUCT_ID.guarana,
          'Guaraná',
          [
            variant(PRODUCT_ID.guaranaCan, 'Lata 350 ml', 550),
            variant(PRODUCT_ID.guarana2l, '2 L', 1200),
          ],
          [],
        ),
      ],
    },
    {
      id: PRODUCT_ID.catDesserts,
      name: 'Sobremesas',
      products: [
        product(
          PRODUCT_ID.pudding,
          'Pudim',
          [variant(PRODUCT_ID.puddingSlice, 'Fatia', 1200)],
          [PRODUCT_ID.syrupGroup],
        ),
      ],
    },
    {
      id: PRODUCT_ID.catBurgers,
      name: 'Lanches',
      products: [
        product(
          PRODUCT_ID.xBacon,
          'X-Bacon',
          [variant(PRODUCT_ID.xBaconOnly, 'Único', 3200)],
          [PRODUCT_ID.doneGroup, PRODUCT_ID.extrasGroup],
        ),
      ],
    },
  ],
  optionGroups: [
    {
      id: PRODUCT_ID.syrupGroup,
      name: 'Calda extra',
      minSelect: 0,
      maxSelect: 1,
      items: [
        variant(PRODUCT_ID.chocolate, 'Chocolate', 200),
        variant(PRODUCT_ID.caramel, 'Caramelo', 200),
      ],
    },
    {
      id: PRODUCT_ID.doneGroup,
      name: 'Ponto',
      minSelect: 1,
      maxSelect: 1,
      items: [
        variant(PRODUCT_ID.rare, 'Mal passado', 0),
        variant(PRODUCT_ID.medium, 'Ao ponto', 0),
      ],
    },
    {
      id: PRODUCT_ID.extrasGroup,
      name: 'Adicionais',
      minSelect: 0,
      maxSelect: 2,
      items: [
        variant(PRODUCT_ID.cheddar, 'Cheddar', 400),
        variant(PRODUCT_ID.egg, 'Ovo', 300),
        variant(PRODUCT_ID.bacon, 'Bacon', 500),
      ],
    },
  ],
};
