// O que a loja deriva do cardápio novo (spec 013, 4.3 e 9; C6).
import type { PublicMenu } from '@foodflow/contracts';
import { describe, expect, it } from 'vitest';
import {
  featuredProducts,
  groupsOfItem,
  isDivisible,
  menuFromPriceCents,
  productOf,
} from '../src/index.js';
import { DEMO_MENU, MENU_ID as ID } from '../testing/index.js';

const productIn = (menu: PublicMenu, id: string) =>
  menu.categories.flatMap((c) => c.products).find((p) => p.id === id)!;

describe('menuFromPriceCents', () => {
  it.each<[string, string, number]>([
    ['produto de grade: o menor preço entre os tamanhos', ID.calabresa, 3490],
    ['produto de grade, faixa especial', ID.quatroQueijos, 3990],
    ['produto sem grade: a menor variação', ID.coca, 600],
  ])('%s', (_name, id, cents) => {
    expect(menuFromPriceCents(productIn(DEMO_MENU, id))).toBe(cents);
  });

  it('o menor preço não precisa ser o do primeiro tamanho', () => {
    const menu = structuredClone(DEMO_MENU);
    productIn(menu, ID.calabresa).prices[2]!.priceCents = 100;

    expect(menuFromPriceCents(productIn(menu, ID.calabresa))).toBe(100);
  });

  it('a variação esgotada não conta', () => {
    const menu = structuredClone(DEMO_MENU);
    productIn(menu, ID.coca).variants[0]!.soldOut = true;

    expect(menuFromPriceCents(productIn(menu, ID.coca))).toBe(1400);
  });

  it('sem preço ou com tudo esgotado, é nulo', () => {
    const menu = structuredClone(DEMO_MENU);
    productIn(menu, ID.coca).variants.forEach((variant) => (variant.soldOut = true));
    productIn(menu, ID.calabresa).prices = [];

    expect(menuFromPriceCents(productIn(menu, ID.coca))).toBeNull();
    expect(menuFromPriceCents(productIn(menu, ID.calabresa))).toBeNull();
  });
});

describe('featuredProducts', () => {
  it('C6: sem destaque, lista vazia', () => {
    expect(featuredProducts(DEMO_MENU)).toEqual([]);
  });

  it('C6: os destaques de todas as categorias, na ordem das categorias e depois pelo nome', () => {
    const menu = structuredClone(DEMO_MENU);
    productIn(menu, ID.xBacon).featured = true;
    productIn(menu, ID.romeu).featured = true;
    productIn(menu, ID.quatroQueijos).featured = true;
    productIn(menu, ID.calabresa).featured = true;

    expect(featuredProducts(menu).map((product) => product.name)).toEqual([
      'Calabresa',
      'Quatro queijos',
      'Romeu e Julieta',
      'X-Bacon',
    ]);
  });

  it('o esgotado continua na lista', () => {
    const menu = structuredClone(DEMO_MENU);
    productIn(menu, ID.coca).featured = true;
    productIn(menu, ID.coca).soldOut = true;

    expect(featuredProducts(menu).map((product) => product.id)).toEqual([ID.coca]);
  });
});

describe('isDivisible e productOf', () => {
  it('a grade é divisível se algum tamanho aceita mais de uma parte', () => {
    expect(isDivisible(DEMO_MENU.grids[0])).toBe(true);
    expect(isDivisible(null)).toBe(false);

    const grid = structuredClone(DEMO_MENU.grids[0]!);
    grid.sizes.forEach((size) => (size.maxParts = 1));
    expect(isDivisible(grid)).toBe(false);
  });

  it('productOf devolve a categoria e a grade, ou grade nula sem grade', () => {
    expect(productOf(DEMO_MENU, ID.calabresa)).toMatchObject({
      category: { id: ID.catSalgadas },
      product: { id: ID.calabresa },
      grid: { id: ID.pizzaGrid },
    });
    expect(productOf(DEMO_MENU, ID.coca)?.grid).toBeNull();
    expect(productOf(DEMO_MENU, ID.missing)).toBeUndefined();
  });
});

describe('groupsOfItem', () => {
  it('os grupos da categoria vêm antes dos do produto, sem repetir', () => {
    const menu = structuredClone(DEMO_MENU);
    productIn(menu, ID.coca).optionGroupIds = [ID.addonsGroup];
    menu.categories[2]!.optionGroupIds = [ID.pontoGroup];

    const ref = productOf(menu, ID.coca)!;

    expect(groupsOfItem(menu, [ref, ref]).map((group) => group.id)).toEqual([
      ID.pontoGroup,
      ID.addonsGroup,
    ]);
  });
});
