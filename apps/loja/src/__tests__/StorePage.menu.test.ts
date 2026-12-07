// As abas de categoria e o carregando da loja (loja/cardapio, K2 a K7).
import type { PublicPizzaCatalog, PublicProductCatalog } from '@foodflow/contracts';
import type { App } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import StorePage from '../pages/StorePage.vue';
import {
  DEMO_CATALOG,
  DEMO_PRODUCT_CATALOG,
  FLAVOR,
  FORNO_ALTO_STORE,
} from '@foodflow/store-core/testing';
import { all, fakeApi, get, json, mountPage, settle, text } from './helpers';

let app: App | undefined;

async function openStore({
  pizza = DEMO_CATALOG,
  products,
}: { pizza?: PublicPizzaCatalog; products?: PublicProductCatalog } = {}) {
  fakeApi({
    '/by-host/forno-alto.loja.localhost': () => json(FORNO_ALTO_STORE),
    '/pizza/catalog': () => json(pizza),
    ...(products ? { '/products/catalog': () => json(products) } : {}),
  });
  app = (await mountPage(StorePage)).app;
}

/** Calabresa em destaque, para a faixa "Destaques" existir. */
function pizzaWithFeatured(): PublicPizzaCatalog {
  const catalog = structuredClone(DEMO_CATALOG);
  catalog.flavors.find((flavor) => flavor.id === FLAVOR.calabresa)!.featured = true;
  return catalog;
}

const tabs = () => all('button', get('nav[aria-label="Categorias"]'));
const h2s = () => all('h2').map((heading) => text(heading));

// O jsdom não tem scrollIntoView nem IntersectionObserver: os dois são falsos.
const scrollIntoView = vi.fn();
const proto = Element.prototype as { scrollIntoView?: unknown };
const original = proto.scrollIntoView;

type Entry = { target: Element; isIntersecting: boolean };
let observed: Element[] = [];
let notify: (entries: Entry[]) => void = () => undefined;
class FakeObserver {
  constructor(callback: (entries: Entry[]) => void) {
    notify = callback;
  }
  observe(element: Element) {
    observed.push(element);
  }
  disconnect() {
    observed = [];
  }
}

let warnings: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  warnings = vi.spyOn(console, 'warn');
  scrollIntoView.mockClear();
  proto.scrollIntoView = scrollIntoView;
  observed = [];
});
afterEach(() => {
  app?.unmount();
  document.body.innerHTML = '';
  proto.scrollIntoView = original;
  expect(warnings).not.toHaveBeenCalled();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('abas de categoria', () => {
  it('K2: um botão por seção, na ordem dos h2, sem "Nossas unidades"', async () => {
    await openStore({
      pizza: pizzaWithFeatured(),
      products: structuredClone(DEMO_PRODUCT_CATALOG),
    });

    const labels = tabs().map((tab) => text(tab));
    expect(labels).toEqual([
      'Destaques',
      'Pizzas',
      'Pizzas doces',
      'Refrigerantes',
      'Sobremesas',
      'Lanches',
    ]);
    expect(h2s().slice(0, labels.length)).toEqual(labels);
    expect(labels).not.toContain('Nossas unidades');
  });

  it('K3: clicar na aba rola até o h2 da seção e leva o foco para ele', async () => {
    await openStore({ products: structuredClone(DEMO_PRODUCT_CATALOG) });

    const tab = tabs().find((candidate) => text(candidate) === 'Sobremesas')!;
    tab.click();
    await settle();

    const heading = all('h2').find((candidate) => text(candidate) === 'Sobremesas')!;
    expect(scrollIntoView.mock.contexts).toContain(heading);
    expect(scrollIntoView).toHaveBeenCalledWith(expect.objectContaining({ block: 'start' }));
    expect(document.activeElement).toBe(heading);
  });

  it('K4: a seção que o observador marca como visível deixa a aba ativa, e só ela', async () => {
    vi.stubGlobal('IntersectionObserver', FakeObserver);
    await openStore({ products: structuredClone(DEMO_PRODUCT_CATALOG) });

    const heading = all('h2').find((candidate) => text(candidate) === 'Refrigerantes')!;
    const section = observed.find((element) => element.contains(heading))!;
    notify([{ target: section, isIntersecting: true }]);
    await settle();

    const current = tabs().filter((tab) => tab.getAttribute('aria-current') === 'true');
    expect(current.map((tab) => text(tab))).toEqual(['Refrigerantes']);
  });

  it('B8: com a página rolada até o fim, só a última aba fica ativa', async () => {
    vi.stubGlobal('IntersectionObserver', FakeObserver);
    await openStore({ products: structuredClone(DEMO_PRODUCT_CATALOG) });
    // O jsdom não tem layout: a página "rolável" e rolada até o fim é montada à mão.
    vi.spyOn(document.documentElement, 'scrollHeight', 'get').mockReturnValue(3000);
    vi.stubGlobal('scrollY', 3000 - window.innerHeight);

    window.dispatchEvent(new Event('scroll'));
    await settle();

    const current = tabs().filter((tab) => tab.getAttribute('aria-current') === 'true');
    expect(current.map((tab) => text(tab))).toEqual(['Lanches']);
  });

  it('K5: sem IntersectionObserver a página monta e a primeira aba fica ativa', async () => {
    vi.stubGlobal('IntersectionObserver', undefined);
    await openStore({ products: structuredClone(DEMO_PRODUCT_CATALOG) });

    const current = tabs().filter((tab) => tab.getAttribute('aria-current') === 'true');
    expect(current.map((tab) => text(tab))).toEqual(['Destaques']);
  });

  it('K6: com uma seção só, não há abas', async () => {
    const savory = {
      ...DEMO_CATALOG,
      flavors: DEMO_CATALOG.flavors.filter((flavor) => flavor.category === 'savory'),
    };
    await openStore({ pizza: savory });

    expect(h2s()[0]).toBe('Pizzas');
    expect(all('nav[aria-label="Categorias"]')).toHaveLength(0);
  });
});

describe('carregando', () => {
  it('K7: enquanto a API não responde, um status "Carregando a loja" e nenhum h1', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise<Response>(() => undefined)),
    );
    app = (await mountPage(StorePage)).app;

    expect(text(get('[role="status"]'))).toBe('Carregando a loja');
    expect(all('h1')).toHaveLength(0);
  });

  it('com a loja carregada, o status some', async () => {
    await openStore();

    expect(all('[role="status"]')).toHaveLength(0);
  });
});
