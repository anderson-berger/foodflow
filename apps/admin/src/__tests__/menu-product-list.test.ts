// Lista de produtos do cardápio novo (spec 013, tarefa 8): preço em texto, ordem e busca.
import { describe, expect, it } from 'vitest';
import {
  isMenuEmpty,
  normalizeSearch,
  productPriceText,
  productSections,
  rangeText,
  sortProducts,
} from '../modules/menu/product-list';
import { productsShortcutText } from '../modules/home/home-view';
import { category, id, product, staffMenu, variant } from './menu-fixtures';

describe('preço do produto', () => {
  const menu = staffMenu();
  const salgadas = menu.categories[0]!;
  const bebidas = menu.categories[2]!;

  it('faixa: o menor e o maior preço dos tamanhos ativos', () => {
    const calabresa = product(100, { tierId: id(30) });

    expect(productPriceText(calabresa, salgadas, menu)).toBe('R$ 40,00 a R$ 50,00');
  });

  it('preço próprio: ignora o tamanho inativo', () => {
    const own = product(100, {
      prices: [
        { sizeId: id(10), priceCents: 2500 },
        { sizeId: id(11), priceCents: 3900 },
        { sizeId: id(12), priceCents: 5900 },
      ],
    });

    expect(productPriceText(own, salgadas, menu)).toBe('R$ 39,00 a R$ 59,00');
  });

  it('um preço só aparece sem faixa', () => {
    const one = product(100, { prices: [{ sizeId: id(11), priceCents: 4500 }] });

    expect(productPriceText(one, salgadas, menu)).toBe('R$ 45,00');
  });

  it('sem grade: as variações ativas', () => {
    const coca = product(100, {
      categoryId: bebidas.id,
      variants: [
        variant(1, { priceCents: 600 }),
        variant(2, { priceCents: 1400 }),
        variant(3, { priceCents: 100, active: false }),
      ],
    });

    expect(productPriceText(coca, bebidas, menu)).toBe('R$ 6,00 a R$ 14,00');
  });

  it('sem preço nenhum', () => {
    expect(rangeText([])).toBe('Sem preço');
    expect(productPriceText(product(100), bebidas, menu)).toBe('Sem preço');
  });
});

describe('ordem e busca', () => {
  it('destaques primeiro; depois o nome em pt-BR, sem separar acento', () => {
    const list = [
      product(1, { name: 'Zebra' }),
      product(2, { name: 'Árvore' }),
      product(3, { name: 'Beta', featured: true }),
      product(4, { name: 'Alfa' }),
      product(5, { name: 'Çaco', featured: true }),
    ];

    expect(sortProducts(list).map((p) => p.name)).toEqual([
      'Beta',
      'Çaco',
      'Alfa',
      'Árvore',
      'Zebra',
    ]);
  });

  it('a busca ignora acento e caixa', () => {
    expect(normalizeSearch('  CAMARÃO  ')).toBe('camarao');
    expect(normalizeSearch('Linguiça')).toBe(normalizeSearch('linguica'));
  });

  const menu = staffMenu({
    products: [
      product(1, { name: 'Calabresa', categoryId: id(21) }),
      product(2, { name: 'Camarão', categoryId: id(21), featured: true }),
      product(3, { name: 'Coca-Cola', categoryId: id(23) }),
    ],
  });

  it('sem busca, um cartão por categoria, na ordem, inclusive as vazias', () => {
    const sections = productSections(menu, '');

    expect(sections.map((s) => s.category.name)).toEqual([
      'Salgadas',
      'Doces',
      'Bebidas',
      'Combos',
      'Calzones',
    ]);
    expect(sections[0]?.products.map((p) => p.name)).toEqual(['Camarão', 'Calabresa']);
    expect(sections[1]?.products).toEqual([]);
  });

  it('com busca, os cartões sem resultado somem', () => {
    const sections = productSections(menu, 'CAMARAO');

    expect(sections.map((s) => s.category.name)).toEqual(['Salgadas']);
    expect(sections[0]?.products.map((p) => p.name)).toEqual(['Camarão']);
    expect(productSections(menu, 'xyz')).toEqual([]);
  });
});

describe('cardápio vazio e atalho do Início', () => {
  it('vazio é sem categoria e sem grade', () => {
    expect(isMenuEmpty(staffMenu({ categories: [], grids: [] }))).toBe(true);
    expect(isMenuEmpty(staffMenu({ categories: [] }))).toBe(false);
    expect(isMenuEmpty(staffMenu({ grids: [], categories: [category(1)] }))).toBe(false);
  });

  it('o atalho conta os produtos ativos', () => {
    expect(productsShortcutText(1)).toBe('1 produto');
    expect(productsShortcutText(5)).toBe('5 produtos');
    expect(productsShortcutText(null)).toBe('Produtos e categorias');
  });
});
