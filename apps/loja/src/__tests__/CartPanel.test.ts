// A sacola do Balcão: barra e sheet no celular, coluna no desktop (loja/carrinho, K1 a K12).
import type { PizzaItemInput, PizzaQuote } from '@foodflow/contracts';
import { quotePizza } from '@foodflow/pizza-pricing';
import { useCartStore } from '@foodflow/store-core';
import {
  DEMO_CATALOG,
  FLAVOR,
  FORNO_ALTO_STORE,
  ITEM,
  SIZE,
  apiError,
  fakeApi,
  json,
} from '@foodflow/store-core/testing';
import { Screen } from 'quasar';
import { defineComponent, h, type App, type Component } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import BuilderPage from '../modules/pizza-builder/pages/BuilderPage.vue';
import StorePage from '../pages/StorePage.vue';
import UiToastHost from '../ui/UiToastHost.vue';
import { useToast } from '../ui/toast';
import { all, get, mountPage, setMobile, settle, text } from './helpers';

let app: App | undefined;
const wide = Screen.lt.md;
const width = Screen.width;

const input = (quantity: number): PizzaItemInput => ({
  sizeId: SIZE.media,
  fractions: [{ position: 0, flavorId: FLAVOR.calabresa }],
  options: [{ itemId: ITEM.semBorda }],
  quantity,
});
function quoteOf(quantity: number): PizzaQuote {
  const result = quotePizza(DEMO_CATALOG, input(quantity));
  if (!result.ok) throw new Error(result.error);
  return result.quote;
}
function addItem() {
  useCartStore().add('Média', input(1), quoteOf(1));
}

const STORE = '/by-host/forno-alto.loja.localhost';

/** A loja (ou o montador) com o toast ao lado, como o App monta. */
async function openPage(
  page: Component = StorePage,
  quote: () => Response | Promise<Response> = () => json(quoteOf(2)),
  path = '/',
) {
  fakeApi({
    [STORE]: () => json(FORNO_ALTO_STORE),
    [`${STORE}/pizza/catalog`]: () => json(DEMO_CATALOG),
    '/pizza/quote': quote,
  });
  const Root = defineComponent({ render: () => [h(page), h(UiToastHost)] });
  const mounted = await mountPage(Root, { path });
  app = mounted.app;
  return mounted.router;
}

let warnings: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  warnings = vi.spyOn(console, 'warn');
});
afterEach(() => {
  useToast().dismiss();
  app?.unmount();
  document.body.innerHTML = '';
  expect(warnings).not.toHaveBeenCalled();
  Screen.lt.md = wide;
  Screen.width = width;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const click = async (element: HTMLElement) => {
  element.click();
  await settle();
};
// O UiButton leva um "Enviando" escondido dentro do botão.
const button = (label: string, root: ParentNode = document.body) =>
  all('button', root).find((b) => text(b).replace(' Enviando', '') === label);
const bar = () => get('footer button');
const labelled = (label: string, root: ParentNode = document.body) =>
  get(`[aria-label="${label}"]`, root);
const sheet = () => get('[role="dialog"]');
const remove = () => all('button[data-remove]');

describe('celular', () => {
  beforeEach(() => setMobile(true));

  it('K1: sem itens, não há rodapé', async () => {
    await openPage();

    expect(all('footer')).toHaveLength(0);
  });

  it('K2 e K3: um item mostra a barra, que abre a sacola em sheet', async () => {
    await openPage();
    addItem();
    await settle();

    expect(get('footer').classList).toContain('fixed-bottom');
    expect(all('footer button')).toHaveLength(1);
    expect(text(get('.ui-cart__count'))).toBe('1');
    expect(text(bar())).toContain('Ver carrinho');
    expect(text(bar())).toContain('R$ 49,90');

    await click(bar());

    expect(text(get('h2', sheet()))).toBe('Sua sacola');
    expect(text(sheet())).toContain('Calabresa (inteira)');
    expect(get('[aria-label="Quantidade de Calabresa (inteira)"]', sheet())).toBeTruthy();
    expect(button('Finalizar pedido', sheet())).toBeTruthy();
  });

  it('K4: mais um recota; a linha fica ocupada e depois mostra o total novo', async () => {
    let answer!: (response: Response) => void;
    const quote = () => new Promise<Response>((resolve) => (answer = resolve));
    await openPage(StorePage, quote);
    addItem();
    await settle();
    await click(bar());

    await click(labelled('Aumentar', sheet()));

    expect(get('li[aria-busy="true"]', sheet())).toBeTruthy();
    expect(labelled('Aumentar', sheet()).hasAttribute('disabled')).toBe(true);

    answer(json(quoteOf(2)));
    await settle();

    expect(all('li[aria-busy="true"]')).toHaveLength(0);
    expect(text(get('output', sheet()))).toBe('2');
    expect(text(sheet())).toContain('R$ 99,80');
    expect(text(get('dl', sheet()))).toContain('R$ 99,80');
    expect(text(bar())).toContain('R$ 99,80');
  });

  it('K5: a cotação falha, a quantidade volta a 1 e o erro aparece na linha', async () => {
    await openPage(StorePage, () => apiError(500, 'internal_error'));
    addItem();
    await settle();
    await click(bar());

    await click(labelled('Aumentar', sheet()));

    expect(text(get('output', sheet()))).toBe('1');
    expect(text(get('li [role="alert"]', sheet()))).toBe(
      'Não foi possível mudar a quantidade. Tente de novo.',
    );
    expect(text(sheet())).toContain('R$ 49,90');
  });

  it('K6 e K7: remover tira o item, avisa com "Desfazer" e devolve o foco; desfazer repõe', async () => {
    await openPage();
    addItem();
    addItem();
    await settle();
    await click(bar());
    const names = () => all('li p:first-child', sheet()).map((p) => text(p));
    expect(remove()).toHaveLength(2);

    await click(remove()[0]!);

    expect(remove()).toHaveLength(1);
    expect(text(get('[role="status"]'))).toContain('Calabresa (inteira) removido');
    expect(text(get('.ui-toast__action'))).toBe('Desfazer');
    expect(document.activeElement).toBe(remove()[0]);

    await click(get('.ui-toast__action'));

    expect(remove()).toHaveLength(2);
    expect(names()).toEqual(['Calabresa (inteira)', 'Calabresa (inteira)']);
  });

  it('K6: removendo o último da lista, o foco vai para "Finalizar pedido"', async () => {
    await openPage();
    addItem();
    addItem();
    await settle();
    await click(bar());

    await click(remove()[1]!);

    expect(document.activeElement).toBe(button('Finalizar pedido', sheet()));
  });

  it('K7: desfazer põe o item na mesma posição', async () => {
    await openPage();
    const cart = useCartStore();
    addItem();
    useCartStore().add('Grande', { ...input(1), sizeId: SIZE.grande }, quoteOf(1));
    await settle();
    const [first, second] = cart.items;
    await click(bar());

    await click(remove()[0]!);
    await click(get('.ui-toast__action'));

    expect(cart.items.map((item) => item.id)).toEqual([first!.id, second!.id]);
  });

  it('K8: remover o único item fecha a sheet e a barra, e o toast fica', async () => {
    await openPage();
    addItem();
    await settle();
    await click(bar());

    await click(remove()[0]!);

    expect(all('[role="dialog"]')).toHaveLength(0);
    expect(all('footer')).toHaveLength(0);
    expect(text(get('.ui-toast'))).toContain('removido');
  });

  it('K8: remover o último com a sheet aberta leva o foco ao título da página', async () => {
    await openPage();
    addItem();
    await settle();
    await click(bar());

    await click(remove()[0]!);

    await vi.waitFor(() => expect(document.activeElement).toBe(get('h1')));
  });

  it('K12: "Finalizar pedido" fecha a sheet e só então vai para o checkout', async () => {
    const router = await openPage();
    addItem();
    await settle();
    await click(bar());

    await click(button('Finalizar pedido', sheet())!);
    await vi.waitFor(() => expect(router.currentRoute.value.path).toBe('/checkout'));
    await settle();

    // A casca vazia do QDialog fica no DOM; a camada, não.
    expect(all('.ui-layer')).toHaveLength(0);
  });

  it('K11: no montador do celular, a barra do carrinho não aparece', async () => {
    addItem();
    await openPage(BuilderPage, undefined, '/montar');

    expect(all('footer')).toHaveLength(1);
    expect(text(get('footer'))).not.toContain('Ver carrinho');
    expect(all('aside')).toHaveLength(0);
  });
});

describe('desktop', () => {
  beforeEach(() => setMobile(false));

  it('K9: sem itens a coluna mostra o vazio; com itens, a lista e "Finalizar pedido"', async () => {
    await openPage();

    const column = get('aside[aria-labelledby="cart-title"]');
    expect(text(get('h2', column))).toBe('Sua sacola');
    expect(text(column)).toContain('Sua sacola está vazia');
    expect(all('footer')).toHaveLength(0);

    addItem();
    await settle();

    expect(text(get('aside'))).toContain('Calabresa (inteira)');
    expect(button('Finalizar pedido', get('aside'))).toBeTruthy();
    expect(all('footer')).toHaveLength(0);
  });

  it('K9: remover o único item leva o foco ao título', async () => {
    await openPage();
    addItem();
    await settle();

    await click(remove()[0]!);

    expect(document.activeElement).toBe(get('#cart-title'));
    expect(text(get('aside'))).toContain('Sua sacola está vazia');
  });

  it('K10: de 1024 a 1279 px o montador fica sem a sacola (decisão 129)', async () => {
    Screen.width = 1100;
    addItem();
    await openPage(BuilderPage, undefined, '/montar');

    expect(all('aside')).toHaveLength(0);
    expect(all('.builder__cart')).toHaveLength(0);
  });

  it('K10: no montador, a coluna da sacola fica ao lado do resumo e dos passos', async () => {
    Screen.width = 1280;
    addItem();
    await openPage(BuilderPage, undefined, '/montar');

    const grid = get('.builder__grid');
    expect([...grid.children].map((child) => child.className)).toEqual([
      expect.stringContaining('builder__summary'),
      'builder__main',
      'builder__cart',
    ]);
    expect(get('aside', grid)).toBeTruthy();
  });
});
