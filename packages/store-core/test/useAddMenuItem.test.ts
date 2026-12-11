// Os desfechos do "Adicionar" do item novo (spec 013, seção 9). Só o fetch é falso.
import type { MenuItemInput, PublicMenu } from '@foodflow/contracts';
import { quoteItem } from '@foodflow/menu-pricing';
import { createPinia, setActivePinia } from 'pinia';
import { computed, effectScope, type EffectScope } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  useAddMenuItem,
  useCartStore,
  useSizedBuilder,
  useStorefrontStore,
  useVariantBuilder,
} from '../src/index.js';
import {
  DEMO_CATALOG,
  DEMO_MENU,
  FORNO_ALTO_STORE,
  MENU_ID as ID,
  apiError,
  fakeApi,
  json,
} from '../testing/index.js';

let scope: EffectScope;
beforeEach(() => {
  setActivePinia(createPinia());
  scope = effectScope();
});
afterEach(() => {
  scope.stop();
  vi.unstubAllGlobals();
});

/** Calabresa e Quatro queijos na Média, com a borda grátis. */
function sizedInput(): MenuItemInput {
  return {
    kind: 'sized',
    sizeId: ID.media,
    parts: [
      { position: 0, productId: ID.calabresa },
      { position: 1, productId: ID.quatroQueijos },
    ],
    options: [{ itemId: ID.semBorda }],
    quantity: 1,
  };
}

/** O quote que o servidor daria para a entrada. */
function serverQuote(menu: PublicMenu, input: MenuItemInput) {
  const result = quoteItem(menu, input);
  if (!result.ok) throw new Error(result.error);
  return result.quote;
}

async function setup(
  quote: () => Response | Promise<Response>,
  reloaded: () => Response = () => json(DEMO_MENU),
) {
  let menuCalls = 0;
  const fetch = fakeApi({
    '/by-host/forno-alto.loja.localhost': () => json(FORNO_ALTO_STORE),
    '/pizza/catalog': () => json(DEMO_CATALOG),
    '/menu/quote': quote,
    '/menu': () => (menuCalls++ === 0 ? json(DEMO_MENU) : reloaded()),
  });
  const storefront = useStorefrontStore();
  await storefront.load();
  const menu = computed(() => storefront.menu!);
  const { sized, variant, addSized, addVariant } = scope.run(() => {
    const sizedBuilder = useSizedBuilder(menu, ID.calabresa);
    const variantBuilder = useVariantBuilder(menu, ID.coca);
    return {
      sized: sizedBuilder,
      variant: variantBuilder,
      addSized: useAddMenuItem(sizedBuilder),
      addVariant: useAddMenuItem(variantBuilder),
    };
  })!;
  sized.addPart(ID.quatroQueijos);
  fetch.mockClear();
  const urls = () => fetch.mock.calls.map(([url]) => url.split('/').slice(-2).join('/'));
  return { fetch, urls, sized, variant, addSized, addVariant, cart: useCartStore() };
}

describe('useAddMenuItem', () => {
  it('mesmo preço: o quote do servidor vai para o carrinho', async () => {
    // Um summary diferente mostra de onde veio o item.
    const quote = { ...serverQuote(DEMO_MENU, sizedInput()), summary: 'do servidor' };
    const { fetch, urls, sized, addSized, cart } = await setup(() => json(quote));

    const sending = addSized.add();
    expect(addSized.status.value).toBe('sending');

    expect(await sending).toBe('added');
    expect(addSized.status.value).toBe('idle');
    expect(addSized.message.value).toBeNull();
    // O item guarda a mesma entrada que foi enviada à cotação.
    expect(cart.items).toEqual([
      { id: expect.any(String) as string, kind: 'item', input: sized.input.value, quote },
    ]);
    expect(urls()).toEqual(['menu/quote']);
    const [, init] = fetch.mock.calls[0]!;
    expect(init?.method).toBe('POST');
    expect(JSON.parse(init?.body as string)).toEqual(sized.input.value);
  });

  it('o item de variação também entra no carrinho', async () => {
    const input = {
      kind: 'variant' as const,
      productId: ID.coca,
      variantId: ID.cocaLata,
      options: [],
      quantity: 1,
    };
    const { variant, addVariant, cart } = await setup(() => json(serverQuote(DEMO_MENU, input)));

    expect(await addVariant.add()).toBe('added');

    expect(cart.items[0]).toMatchObject({ kind: 'item', input: variant.input.value });
  });

  it('preço diferente: recarrega o cardápio, avisa e não adiciona', async () => {
    const changed = structuredClone(DEMO_MENU);
    changed.categories[0]!.products[4]!.prices[1]!.priceCents = 6000;
    const { urls, sized, addSized, cart } = await setup(
      () => json({ ...serverQuote(changed, sizedInput()), unitPriceCents: 6000, totalCents: 6000 }),
      () => json(changed),
    );

    expect(await addSized.add()).toBe('price-changed');

    expect(cart.count).toBe(0);
    expect(urls()).toEqual(['menu/quote', 'forno-alto.loja.localhost/menu']);
    expect(addSized.message.value).toBe('Os preços foram atualizados. Confira o total.');
    expect(sized.breakdown.value?.baseCents).toBe(6000);
    expect(addSized.status.value).toBe('idle');
  });

  it('422 option_sold_out: recarrega, faz o prune e mantém o aviso', async () => {
    const changed = structuredClone(DEMO_MENU);
    changed.optionGroups[1]!.items[0]!.soldOut = true; // Bacon
    const { sized, addSized, cart } = await setup(
      () => apiError(422, 'option_sold_out'),
      () => json(changed),
    );
    sized.toggleOption(ID.bacon);
    expect(sized.options.value.has(ID.bacon)).toBe(true);

    expect(await addSized.add()).toBe('catalog-changed');

    expect(sized.options.value.has(ID.bacon)).toBe(false);
    expect(sized.parts.value).toEqual([ID.calabresa, ID.quatroQueijos]);
    expect(cart.count).toBe(0);
    expect(addSized.message.value).toBe('O cardápio mudou. Revise sua escolha.');
  });

  it('422 product_sold_out: a parte esgotada sai do item', async () => {
    const changed = structuredClone(DEMO_MENU);
    changed.categories[0]!.products[4]!.soldOut = true;
    const { sized, addSized } = await setup(
      () => apiError(422, 'product_sold_out'),
      () => json(changed),
    );

    expect(await addSized.add()).toBe('catalog-changed');

    expect(sized.parts.value).toEqual([ID.calabresa]);
  });

  it('422 variant_sold_out: a variação passa para a próxima', async () => {
    const changed = structuredClone(DEMO_MENU);
    changed.categories[2]!.products[0]!.variants[0]!.soldOut = true;
    const { variant, addVariant } = await setup(
      () => apiError(422, 'variant_sold_out'),
      () => json(changed),
    );

    expect(await addVariant.add()).toBe('catalog-changed');

    expect(variant.variantId.value).toBe(ID.coca2l);
  });

  it.each<[string, () => Response | Promise<Response>]>([
    ['falha de rede', () => Promise.reject(new TypeError('sem rede'))],
    ['5xx', () => apiError(500, 'internal_error')],
  ])('%s: avisa, mantém as escolhas, e o aviso some na próxima', async (_name, failure) => {
    const { urls, sized, addSized, cart } = await setup(failure);

    expect(await addSized.add()).toBe('failed');

    expect(urls()).toEqual(['menu/quote']);
    expect(cart.count).toBe(0);
    expect(sized.parts.value).toEqual([ID.calabresa, ID.quatroQueijos]);
    expect(addSized.message.value).toBe('Não foi possível adicionar. Tente de novo.');

    sized.removePart(1);
    expect(addSized.message.value).toBeNull();
  });

  it('se o cardápio não recarrega, é uma falha comum', async () => {
    const { addSized, cart } = await setup(
      () => apiError(422, 'option_sold_out'),
      () => apiError(500, 'internal_error'),
    );

    expect(await addSized.add()).toBe('failed');
    expect(addSized.status.value).toBe('idle');
    expect(cart.count).toBe(0);
  });
});
