import { describe, expect, it } from 'vitest';
import { fromPriceCents, maxFlavorsOf, tierBadge } from '../modules/pizza-builder/menu';
import { DEMO_CATALOG, TIER } from './catalog-fixture';

const flavor = (name: string) => DEMO_CATALOG.flavors.find((f) => f.name === name)!;

describe('menu', () => {
  it.each<[string, number, string | null]>([
    ['Calabresa', 3490, null],
    ['Quatro queijos', 3990, 'ESPECIAL'],
    ['Romeu e Julieta', 3290, null],
  ])('%s: a partir de %i, selo %s', (name, cents, badge) => {
    expect(fromPriceCents(DEMO_CATALOG, flavor(name))).toBe(cents);
    expect(tierBadge(DEMO_CATALOG, flavor(name))).toBe(badge);
  });

  it('o menor preço não precisa ser o do primeiro tamanho', () => {
    const catalog = structuredClone(DEMO_CATALOG);
    catalog.tiers.find((tier) => tier.id === TIER.tradicional)!.prices[2]!.priceCents = 100;

    expect(fromPriceCents(catalog, flavor('Calabresa'))).toBe(100);
  });

  it('ignora o preço de um tamanho fora do catálogo', () => {
    const catalog = structuredClone(DEMO_CATALOG);
    catalog.sizes.shift();

    expect(fromPriceCents(catalog, flavor('Calabresa'))).toBe(4990);
  });

  it('sem preço em nenhum tamanho, não há "a partir de"', () => {
    const catalog = structuredClone(DEMO_CATALOG);
    catalog.tiers.find((tier) => tier.id === TIER.tradicional)!.prices = [];

    expect(fromPriceCents(catalog, flavor('Calabresa'))).toBeNull();
  });

  it('o maior maxFlavors, e zero sem tamanhos', () => {
    expect(maxFlavorsOf(DEMO_CATALOG)).toBe(4);
    expect(maxFlavorsOf({ ...DEMO_CATALOG, sizes: [] })).toBe(0);
  });
});
