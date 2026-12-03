// Os destaques (spec 004, D12; S11).
import { describe, expect, it } from 'vitest';
import { featuredItems } from '../src/index.js';
import { DEMO_CATALOG, DEMO_PRODUCT_CATALOG, FLAVOR, PRODUCT_ID } from '../testing/index.js';

const pizzaWithFeatured = () => {
  const catalog = structuredClone(DEMO_CATALOG);
  catalog.flavors.find((flavor) => flavor.id === FLAVOR.calabresa)!.featured = true;
  return catalog;
};

describe('featuredItems', () => {
  it('S11: o sabor primeiro, depois o produto', () => {
    const items = featuredItems(pizzaWithFeatured(), DEMO_PRODUCT_CATALOG);

    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({ kind: 'flavor', flavor: { name: 'Calabresa' } });
    expect(items[1]).toMatchObject({ kind: 'product', product: { id: PRODUCT_ID.coke } });
  });

  it('S11: com null em um dos dois, só o outro', () => {
    expect(featuredItems(pizzaWithFeatured(), null).map((item) => item.kind)).toEqual(['flavor']);
    expect(featuredItems(null, DEMO_PRODUCT_CATALOG).map((item) => item.kind)).toEqual(['product']);
    expect(featuredItems(null, null)).toEqual([]);
  });

  it('as ordens são as do cardápio, e o esgotado continua na lista', () => {
    const pizza = pizzaWithFeatured();
    pizza.flavors.find((flavor) => flavor.id === FLAVOR.quatroQueijos)!.featured = true;
    pizza.flavors.find((flavor) => flavor.id === FLAVOR.calabresa)!.soldOut = true;
    const products = structuredClone(DEMO_PRODUCT_CATALOG);
    products.categories[2]!.products[0]!.featured = true; // X-Bacon, depois da Coca-Cola

    const items = featuredItems(pizza, products);

    expect(
      items.map((item) => (item.kind === 'flavor' ? item.flavor.name : item.product.name)),
    ).toEqual(['Calabresa', 'Quatro queijos', 'Coca-Cola', 'X-Bacon']);
  });
});
