// A página da loja, montada com o Quasar. Só o fetch é falso: o api-client é o de verdade.
import {
  DEFAULT_THEME,
  type PublicMenu,
  type PublicStore,
  type SizedItemInput,
} from '@foodflow/contracts';
import { Screen } from 'quasar';
import type { App } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import StorePage from '../pages/StorePage.vue';
import { quoteItem } from '@foodflow/menu-pricing';
import { statusText, useCartStore } from '@foodflow/store-core';
import { DEMO_CATALOG, DEMO_MENU, MENU_ID } from '@foodflow/store-core/testing';
import { all, apiError, fakeApi, get, json, mountPage, settle, text, setMobile } from './helpers';

const CLOSES_AT = '2026-12-03T23:30:00.000Z';

const store: PublicStore = {
  storeName: 'Forno Alto',
  appearance: { theme: DEFAULT_THEME, logoUrl: null, coverUrl: null },
  featuredCoupon: null,
  units: [
    {
      id: '01a227dd-5ac1-7f50-8e7d-ff8cacfb1150',
      name: 'Aeroporto',
      phone: '11987654321',
      addressLine: 'Rua A, 1',
      isOpen: true,
      status: { open: true, paused: false, closesAt: CLOSES_AT, opensAt: null },
      week: [],
      delivery: { mode: 'off', feeCents: null, neighborhoods: [], minutes: null },
      pickup: { enabled: false, minutes: null },
      minOrderCents: 0,
      payments: { cash: false, pix: false, credit: false, debit: false, mealVoucher: false },
    },
    {
      id: '01a227dd-5ac1-7f50-8e7d-ff8cacfb1151',
      name: 'Centro',
      phone: null,
      addressLine: null,
      isOpen: false,
      status: { open: false, paused: false, closesAt: null, opensAt: null },
      week: [],
      delivery: { mode: 'off', feeCents: null, neighborhoods: [], minutes: null },
      pickup: { enabled: false, minutes: null },
      minOrderCents: 0,
      payments: { cash: false, pix: false, credit: false, debit: false, mealVoucher: false },
    },
  ],
};

const STORE_PATH = '/by-host/forno-alto.loja.localhost';
const CATALOG_PATH = '/by-host/forno-alto.loja.localhost/pizza/catalog';

const MENU_PATH = '/by-host/forno-alto.loja.localhost/menu';
const EMPTY_MENU: PublicMenu = { grids: [], categories: [], optionGroups: [] };

let app: App | undefined;

interface Responses {
  store?: () => Response | Promise<Response>;
  catalog?: () => Response | Promise<Response>;
  menu?: () => Response | Promise<Response>;
}

async function openStore({
  store: storeResponse = () => json(store),
  catalog = () => json(DEMO_CATALOG),
  menu = () => json(DEMO_MENU),
}: Responses = {}) {
  const fetch = fakeApi({
    [STORE_PATH]: storeResponse,
    [CATALOG_PATH]: catalog,
    [MENU_PATH]: menu,
  });
  const mounted = await mountPage(StorePage);
  app = mounted.app;
  return { fetch, router: mounted.router };
}

const units = () => all('li.unit');
const headings = (selector: string) => all(selector).map((heading) => text(heading));
const PRODUCT_LINKS = 'a[href^="/montar?produto="]';
/** O nome acessível do card: o texto do elemento do aria-labelledby. */
const accessibleName = (element: HTMLElement) =>
  text(document.getElementById(element.getAttribute('aria-labelledby') ?? '') ?? element);

// Um componente não registrado só gera aviso: sem isto, o teste passaria sem montá-lo.
// No celular não há coluna da sacola nem barra sem itens; a barra só existe nele.
const wide = Screen.lt.md;
let warnings: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  setMobile(true);
  warnings = vi.spyOn(console, 'warn');
});
afterEach(() => {
  Screen.lt.md = wide;
  app?.unmount();
  document.body.innerHTML = '';
  expect(warnings).not.toHaveBeenCalled();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('endereço da loja', () => {
  it('chama a API com o hostname, sem a porta', async () => {
    // O ambiente do teste é http://forno-alto.loja.localhost:9002 (vitest.config.ts).
    expect(location.host).toBe('forno-alto.loja.localhost:9002');

    const { fetch } = await openStore();

    expect(fetch.mock.calls.map(([url]) => url).sort()).toEqual([
      '/api/public/stores/by-host/forno-alto.loja.localhost',
      '/api/public/stores/by-host/forno-alto.loja.localhost/menu',
      '/api/public/stores/by-host/forno-alto.loja.localhost/pizza/catalog',
      '/api/public/stores/by-host/forno-alto.loja.localhost/products/catalog',
    ]);
  });
});

describe('loja encontrada', () => {
  it('mostra o nome da loja e cada unidade com o selo certo', async () => {
    await openStore();

    expect(text(get('h1'))).toBe('Forno Alto');
    expect(units().map((unit) => text(get('h2', unit)))).toEqual(['Aeroporto', 'Centro']);
    expect(text(units()[0])).toContain('Aberta agora');
    expect(text(units()[0])).not.toContain('Fechada');
    expect(text(units()[1])).toContain('Fechada');
    expect(text(units()[1])).not.toContain('Aberta agora');
  });

  it('endereço e telefone só aparecem quando existem', async () => {
    await openStore();
    const [withContact, without] = units();

    expect(text(withContact)).toContain('Rua A, 1');
    expect(text(get('a', withContact))).toBe('(11) 98765-4321');
    expect(get('a', withContact).getAttribute('href')).toBe('tel:+5511987654321');
    expect(all('p', without)).toHaveLength(0);
    expect(all('a', without)).toHaveLength(0);
  });

  it('formata telefone fixo', async () => {
    const [unit] = store.units;
    await openStore({
      store: () => json({ ...store, units: [{ ...unit!, phone: '1133334444' }] }),
    });

    expect(text(get('li.unit a'))).toBe('(11) 3333-4444');
  });

  it('sem unidades, avisa', async () => {
    await openStore({ store: () => json({ ...store, units: [] }) });

    expect(text()).toContain('Nenhuma unidade disponível no momento.');
    expect(text(get('header'))).toContain('Fechada');
  });
});

describe('cabeçalho', () => {
  it('mostra a sigla, e o estado da unidade aberta ("Aberta · fecha às …")', async () => {
    await openStore();

    const open = statusText(
      { open: true, paused: false, closesAt: CLOSES_AT, opensAt: null },
      new Date(),
    );
    expect(open).toMatch(/^Aberta · fecha às \d{2}:\d{2}$/);
    expect(text(all('header [aria-hidden="true"]')[0])).toBe('FA');
    expect(text(get('header'))).toContain(open);
  });

  it.each([
    ['Pizzaria', 'P'],
    ['  cantina da vó  ', 'CD'],
  ])('a sigla de "%s" é "%s"', async (storeName, initials) => {
    await openStore({ store: () => json({ ...store, storeName }) });

    expect(text(all('header [aria-hidden="true"]')[0])).toBe(initials);
  });

  it('sem unidade aberta, mostra "Fechada"', async () => {
    const closed = store.units.map((unit) => ({
      ...unit,
      isOpen: false,
      status: { ...unit.status, open: false, closesAt: null },
    }));
    await openStore({ store: () => json({ ...store, units: closed }) });

    expect(text(get('header'))).toContain('Fechada');
  });
});

describe('cardápio', () => {
  it('mostra as categorias na ordem do cardápio, com os produtos da grade como links', async () => {
    await openStore();

    expect(headings('h2').slice(0, 6)).toEqual([
      'Salgadas',
      'Doces',
      'Bebidas',
      'Lanches',
      'Combos',
      'Nossas unidades',
    ]);
    // Calabresa e as outras são de grade com divisão: cada uma abre o montador.
    expect(all(PRODUCT_LINKS).map(accessibleName)).toEqual([
      'Calabresa',
      'Margherita',
      'Portuguesa',
      'Frango com catupiry',
      'Quatro queijos',
      'Parma e rúcula',
      'Chocolate com morango',
      'Romeu e Julieta',
    ]);
    expect(all('a[href="/montar"]')).toHaveLength(0);
    expect(text()).toContain('a partir de R$ 34,90');
  });

  it('cada produto de grade abre o montador com ele na primeira parte', async () => {
    const { router } = await openStore();

    const link = get(`a[href="/montar?produto=${MENU_ID.quatroQueijos}"]`);
    expect(text(link)).toContain('Quatro queijos');
    expect(text(link)).toContain('a partir de R$ 39,90');

    link.click();

    // A rota carrega a página sob demanda: um settle só não basta.
    await vi.waitFor(() => {
      expect(router.currentRoute.value.fullPath).toBe(`/montar?produto=${MENU_ID.quatroQueijos}`);
    });
  });

  it('o produto sem grade e o combo abrem a página do produto, e não o montador', async () => {
    await openStore();

    const card = all('button').find((candidate) => accessibleName(candidate) === 'Coca-Cola')!;
    card.click();
    await settle();

    expect(get('[role="dialog"]')).toBeTruthy();
  });

  it('categoria sem produto não ganha seção', async () => {
    const menu = structuredClone(DEMO_MENU);
    menu.categories.find((category) => category.id === MENU_ID.catDoces)!.products = [];
    await openStore({ menu: () => json(menu) });

    expect(headings('h2')).not.toContain('Doces');
    expect(headings('h2')).toContain('Salgadas');
  });

  it('cardápio vazio: sem seções', async () => {
    await openStore({ menu: () => json(EMPTY_MENU) });

    expect(text()).not.toContain('Monte sua pizza');
    expect(headings('h2')).toEqual(['Nossas unidades', 'Aeroporto', 'Centro']);
    expect(all(PRODUCT_LINKS)).toHaveLength(0);
  });

  it('sem o cardápio novo, avisa e "Tentar de novo" recarrega só ele', async () => {
    let calls = 0;
    const { fetch } = await openStore({
      menu: () => (calls++ === 0 ? apiError(500, 'internal_error') : json(DEMO_MENU)),
    });

    expect(text()).toContain('Não foi possível carregar o cardápio.');

    get('button').click();
    await settle();

    expect(fetch.mock.calls.filter(([url]) => url.endsWith('/menu'))).toHaveLength(2);
    expect(headings('h2')).toContain('Salgadas');
  });
});

describe('carrinho', () => {
  function addItem() {
    const input: SizedItemInput = {
      kind: 'sized',
      sizeId: MENU_ID.media,
      parts: [{ position: 0, productId: MENU_ID.calabresa }],
      options: [{ itemId: MENU_ID.semBorda }],
      quantity: 1,
    };
    const result = quoteItem(DEMO_MENU, input);
    if (!result.ok) throw new Error(result.error);
    useCartStore().addItem(input, result.quote);
  }

  const bar = () => all('footer button');
  // O UiButton leva um "Enviando" escondido dentro do botão.
  const button = (label: string) =>
    all('button').find((candidate) => text(candidate).replace(' Enviando', '') === label);

  it('sem itens, não há barra', async () => {
    await openStore();

    expect(all('footer')).toHaveLength(0);
  });

  it('a barra mostra o total, e "Remover" no diálogo esvazia e esconde a barra', async () => {
    await openStore();
    addItem();
    await settle();

    // Fixa na tela, e não no fim da página.
    expect(get('footer').classList).toContain('fixed-bottom');
    expect(
      ['.ui-cart__count', '.ui-cart__left > span:last-child', '.ui-cart__total'].map((part) =>
        text(get(part, bar()[0])),
      ),
    ).toEqual(['1', 'Ver carrinho', 'R$ 49,90']);

    bar()[0]!.click();
    await settle();

    expect(text()).toContain('Calabresa (inteira)');
    expect(text()).toContain('Média · Sem borda recheada');
    expect(text()).toContain('Finalizar pedido');

    button('Remover')!.click();
    await settle();

    expect(all('footer')).toHaveLength(0);
    expect(text()).not.toContain('Finalizar pedido');

    // Um item novo traz a barra de volta, sem reabrir a lista.
    addItem();
    await settle();

    expect(all('footer')).toHaveLength(1);
    expect(text()).not.toContain('Finalizar pedido');
  });
});

describe('erros', () => {
  it('404 → "Loja não encontrada", sem botão de tentar de novo', async () => {
    await openStore({
      store: () => apiError(404, 'not_found'),
      catalog: () => apiError(404, 'not_found'),
    });

    expect(text(get('h1'))).toBe('Loja não encontrada');
    expect(all('button')).toHaveLength(0);
  });

  it.each<[string, () => Response | Promise<Response>]>([
    ['falha de rede', () => Promise.reject(new TypeError('sem rede'))],
    ['erro da API', () => apiError(500, 'internal_error')],
    ['HTML de um 502', () => new Response('<h1>Bad Gateway</h1>', { status: 502 })],
  ])('%s → mensagem genérica, e "Tentar de novo" recarrega', async (_name, failure) => {
    let calls = 0;
    const { fetch } = await openStore({
      store: () => (calls++ === 0 ? failure() : json(store)),
    });

    expect(text()).toContain('Não foi possível carregar a loja.');
    expect(text()).not.toContain('Loja não encontrada');

    get('button').click();
    await settle();

    expect(fetch).toHaveBeenCalledTimes(8);
    expect(text(get('h1'))).toBe('Forno Alto');
  });
});
