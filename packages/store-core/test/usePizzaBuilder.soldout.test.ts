// Esgotado no montador de pizza (spec 004, D9; S9, S9b e S10).
import type { PublicPizzaCatalog } from '@foodflow/contracts';
import { createPinia, setActivePinia } from 'pinia';
import { computed, effectScope, ref, type EffectScope } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAddToCart, usePizzaBuilder, useStorefrontStore } from '../src/index.js';
import {
  DEMO_CATALOG,
  FLAVOR,
  FORNO_ALTO_STORE,
  ITEM,
  apiError,
  fakeApi,
  json,
} from '../testing/index.js';

function soldOut(change: (catalog: PublicPizzaCatalog) => void): PublicPizzaCatalog {
  const catalog = structuredClone(DEMO_CATALOG);
  change(catalog);
  return catalog;
}

const withoutCalabresa = () =>
  soldOut((catalog) => {
    catalog.flavors.find((flavor) => flavor.id === FLAVOR.calabresa)!.soldOut = true;
  });

describe('usePizzaBuilder: esgotado', () => {
  it('S9: a Calabresa esgotada não pode ser adicionada', () => {
    const builder = usePizzaBuilder(ref(withoutCalabresa()));

    expect(builder.canAddFlavor(FLAVOR.calabresa)).toBe(false);
    expect(builder.canAddFlavor(FLAVOR.margherita)).toBe(true);
    expect(builder.canAddFlavor('00000000-0000-7000-8000-999999999999')).toBe(false);

    builder.addFlavor(FLAVOR.calabresa);
    expect(builder.fractions.value).toEqual([]);
    builder.addFlavor(FLAVOR.margherita);
    expect(builder.fractions.value).toEqual([FLAVOR.margherita]);
  });

  it('S9b: o ?sabor= de um sabor esgotado não entra', () => {
    const builder = usePizzaBuilder(ref(withoutCalabresa()), FLAVOR.calabresa);

    expect(builder.fractions.value).toEqual([]);
  });

  it('S9b: a opção grátis esgotada de um grupo obrigatório não é pré-selecionada', () => {
    const catalog = soldOut((c) => {
      c.optionGroups[0]!.items[0]!.soldOut = true; // Sem borda recheada
    });

    const builder = usePizzaBuilder(ref(catalog));

    expect([...builder.options.value.keys()]).toEqual([]);
  });

  it('uma opção esgotada não liga', () => {
    const catalog = soldOut((c) => {
      c.optionGroups[1]!.items[0]!.soldOut = true; // Bacon
    });
    const builder = usePizzaBuilder(ref(catalog));

    builder.toggleOption(ITEM.bacon);
    expect(builder.options.value.has(ITEM.bacon)).toBe(false);
    builder.toggleOption(ITEM.azeitona);
    expect(builder.options.value.has(ITEM.azeitona)).toBe(true);
  });

  it('pruneMissing tira o sabor e a opção que esgotaram', () => {
    const catalog = ref(structuredClone(DEMO_CATALOG));
    const builder = usePizzaBuilder(catalog);
    builder.addFlavor(FLAVOR.calabresa);
    builder.addFlavor(FLAVOR.margherita);
    builder.toggleOption(ITEM.bacon);

    catalog.value = soldOut((c) => {
      c.flavors.find((flavor) => flavor.id === FLAVOR.calabresa)!.soldOut = true;
      c.optionGroups[1]!.items[0]!.soldOut = true;
    });
    builder.pruneMissing();

    expect(builder.fractions.value).toEqual([FLAVOR.margherita]);
    expect(builder.options.value.has(ITEM.bacon)).toBe(false);
  });
});

describe('useAddToCart: esgotado entre o carregamento e o "Adicionar"', () => {
  let scope: EffectScope;
  beforeEach(() => {
    setActivePinia(createPinia());
    scope = effectScope();
  });
  afterEach(() => {
    scope.stop();
    vi.unstubAllGlobals();
  });

  it('S10: 422 flavor_sold_out: recarrega e a Calabresa sai da pizza', async () => {
    let catalogCalls = 0;
    fakeApi({
      '/by-host/forno-alto.loja.localhost': () => json(FORNO_ALTO_STORE),
      '/pizza/catalog': () => json(catalogCalls++ === 0 ? DEMO_CATALOG : withoutCalabresa()),
      '/pizza/quote': () => apiError(422, 'flavor_sold_out'),
    });
    const storefront = useStorefrontStore();
    await storefront.load();
    const { builder, addToCart } = scope.run(() => {
      const created = usePizzaBuilder(computed(() => storefront.catalog!));
      return { builder: created, addToCart: useAddToCart(created) };
    })!;
    builder.addFlavor(FLAVOR.calabresa);
    builder.addFlavor(FLAVOR.margherita);

    expect(await addToCart.add()).toBe('catalog-changed');

    expect(builder.fractions.value).toEqual([FLAVOR.margherita]);
  });
});
