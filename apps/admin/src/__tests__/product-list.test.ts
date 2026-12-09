import { describe, expect, it } from 'vitest';
import { priceRange, productGroups, productStatus } from '../modules/product-catalog/product-list';
import { staffProductCatalog } from './fixtures';

const catalog = staffProductCatalog();
const [coca, , pudim] = catalog.products as [
  (typeof catalog.products)[number],
  (typeof catalog.products)[number],
  (typeof catalog.products)[number],
];

describe('productGroups', () => {
  it('um grupo por categoria, na ordem das categorias', () => {
    expect(
      productGroups(catalog).map((g) => [g.category.name, g.products.map((p) => p.name)]),
    ).toEqual([
      ['Refrigerantes', ['Coca-Cola', 'Guaraná']],
      ['Sobremesas', ['Pudim']],
    ]);
  });

  it('categoria inativa e categoria vazia continuam na lista', () => {
    const groups = productGroups({
      ...catalog,
      categories: [{ ...catalog.categories[0]!, active: false }, ...catalog.categories.slice(1)],
      products: [pudim],
    });
    expect(groups.map((g) => [g.category.active, g.products.length])).toEqual([
      [false, 0],
      [true, 1],
    ]);
  });

  it('produto de categoria desconhecida não aparece', () => {
    const groups = productGroups({ ...catalog, products: [{ ...pudim, categoryId: 'x' }] });
    expect(groups.flatMap((g) => g.products)).toEqual([]);
  });
});

describe('priceRange', () => {
  it('uma variação: só o preço', () => {
    expect(priceRange(pudim)).toBe('R$ 12,00');
  });

  it('várias variações: do menor ao maior', () => {
    expect(priceRange(coca)).toBe('R$ 6,00 a R$ 14,00');
  });

  it('preços iguais: só um preço', () => {
    const same = { ...coca, variants: coca.variants.map((v) => ({ ...v, priceCents: 600 })) };
    expect(priceRange(same)).toBe('R$ 6,00');
  });

  it('ignora variação inativa; sem ativas, usa todas', () => {
    const [first, second] = coca.variants as [
      (typeof coca.variants)[number],
      (typeof coca.variants)[number],
    ];
    expect(priceRange({ ...coca, variants: [first, { ...second, active: false }] })).toBe(
      'R$ 6,00',
    );
    expect(
      priceRange({
        ...coca,
        variants: [
          { ...first, active: false },
          { ...second, active: false },
        ],
      }),
    ).toBe('R$ 6,00 a R$ 14,00');
    expect(priceRange({ ...coca, variants: [] })).toBe('');
  });
});

describe('productStatus', () => {
  it('À venda', () => {
    expect(productStatus(coca)).toEqual({ tone: 'success', label: 'À venda' });
  });

  it('Esgotado hoje', () => {
    const sold = { ...coca, availability: { soldOut: true, until: null } };
    expect(productStatus(sold)).toEqual({ tone: 'attention', label: 'Esgotado hoje' });
  });

  it('Desativado vale mais que esgotado', () => {
    const off = { ...coca, active: false, availability: { soldOut: true, until: null } };
    expect(productStatus(off)).toEqual({ tone: 'neutral', label: 'Desativado' });
  });
});
