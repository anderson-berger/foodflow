// Catálogo dos testes Q (spec 004, seções 12 e 14.1), mais um lanche para os casos de grupo.
import type { PublicProductCatalog } from '@foodflow/contracts';

const uuid = (n: number) => `00000000-0000-7000-8000-${String(n).padStart(12, '0')}`;

export const ID = {
  catDrinks: uuid(1),
  catDesserts: uuid(2),
  catBurgers: uuid(3),
  coke: uuid(11),
  pudding: uuid(12),
  xBacon: uuid(13),
  cokeCan: uuid(21),
  coke2l: uuid(22),
  puddingSlice: uuid(23),
  xBaconOnly: uuid(24),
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
  missing: uuid(99),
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
) => ({
  id,
  name,
  description: '',
  featured: false,
  photoUrl: null,
  soldOut: false,
  variants,
  optionGroupIds,
});

export const CATALOG: PublicProductCatalog = {
  categories: [
    {
      id: ID.catDrinks,
      name: 'Refrigerantes',
      products: [
        product(
          ID.coke,
          'Coca-Cola',
          [variant(ID.cokeCan, 'Lata 350 ml', 600), variant(ID.coke2l, '2 L', 1400)],
          [],
        ),
      ],
    },
    {
      id: ID.catDesserts,
      name: 'Sobremesas',
      products: [
        product(ID.pudding, 'Pudim', [variant(ID.puddingSlice, 'Fatia', 1200)], [ID.syrupGroup]),
      ],
    },
    {
      id: ID.catBurgers,
      name: 'Lanches',
      products: [
        product(
          ID.xBacon,
          'X-Bacon',
          [variant(ID.xBaconOnly, 'Único', 3200)],
          [ID.doneGroup, ID.extrasGroup],
        ),
      ],
    },
  ],
  optionGroups: [
    {
      id: ID.syrupGroup,
      name: 'Calda extra',
      minSelect: 0,
      maxSelect: 1,
      items: [variant(ID.chocolate, 'Chocolate', 200), variant(ID.caramel, 'Caramelo', 200)],
    },
    {
      id: ID.doneGroup,
      name: 'Ponto',
      minSelect: 1,
      maxSelect: 1,
      items: [variant(ID.rare, 'Mal passado', 0), variant(ID.medium, 'Ao ponto', 0)],
    },
    {
      id: ID.extrasGroup,
      name: 'Adicionais',
      minSelect: 0,
      maxSelect: 2,
      items: [
        variant(ID.cheddar, 'Cheddar', 400),
        variant(ID.egg, 'Ovo', 300),
        variant(ID.bacon, 'Bacon', 500),
      ],
    },
  ],
};
