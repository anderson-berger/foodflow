import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useStorefrontStore } from '../src/index.js';
import {
  DEMO_CATALOG,
  DEMO_MENU,
  DEMO_PRODUCT_CATALOG,
  FORNO_ALTO_STORE,
  apiError,
  fakeApi,
  json,
  type FakeRoutes,
} from '../testing/index.js';

const STORE_URL = '/by-host/forno-alto.loja.localhost';
const CATALOG_URL = '/pizza/catalog';
const PRODUCTS_URL = '/products/catalog';
const MENU_URL = '/menu';

const routes = (overrides: FakeRoutes = {}): FakeRoutes => ({
  [STORE_URL]: () => json(FORNO_ALTO_STORE),
  [CATALOG_URL]: () => json(DEMO_CATALOG),
  ...overrides,
});

beforeEach(() => setActivePinia(createPinia()));
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('load', () => {
  it('chama as duas rotas com o hostname, sem a porta', async () => {
    const fetch = fakeApi(routes());
    const storefront = useStorefrontStore();
    expect(storefront.status).toBe('idle');

    await storefront.load();

    expect(fetch.mock.calls.map(([url]) => url).sort()).toEqual([
      '/api/public/stores/by-host/forno-alto.loja.localhost',
      '/api/public/stores/by-host/forno-alto.loja.localhost/menu',
      '/api/public/stores/by-host/forno-alto.loja.localhost/pizza/catalog',
      '/api/public/stores/by-host/forno-alto.loja.localhost/products/catalog',
    ]);
    expect(storefront.status).toBe('ready');
    expect(storefront.store).toEqual(FORNO_ALTO_STORE);
    expect(storefront.catalog).toEqual(DEMO_CATALOG);
  });

  it('não chama de novo quando já está pronta', async () => {
    const fetch = fakeApi(routes());
    const storefront = useStorefrontStore();

    await storefront.load();
    await storefront.load();

    expect(fetch).toHaveBeenCalledTimes(4);
  });

  it.each([STORE_URL, CATALOG_URL])('404 em %s → not-found', async (url) => {
    fakeApi(routes({ [url]: () => apiError(404, 'not_found') }));
    const storefront = useStorefrontStore();

    await storefront.load();

    expect(storefront.status).toBe('not-found');
  });

  it('S12: 404 no catálogo de produtos → not-found', async () => {
    fakeApi(routes({ [PRODUCTS_URL]: () => apiError(404, 'not_found') }));
    const storefront = useStorefrontStore();

    await storefront.load();

    expect(storefront.status).toBe('not-found');
  });

  it('S13: load preenche os produtos', async () => {
    fakeApi(routes({ [PRODUCTS_URL]: () => json(DEMO_PRODUCT_CATALOG) }));
    const storefront = useStorefrontStore();

    await storefront.load();

    expect(storefront.products).toEqual(DEMO_PRODUCT_CATALOG);
  });

  it('o 404 vale mesmo que a outra chamada falhe antes', async () => {
    fakeApi(
      routes({
        [STORE_URL]: () => Promise.reject(new TypeError('sem rede')),
        [CATALOG_URL]: () => apiError(404, 'not_found'),
      }),
    );
    const storefront = useStorefrontStore();

    await storefront.load();

    expect(storefront.status).toBe('not-found');
  });

  it('outro erro → error, e dá para tentar de novo', async () => {
    let failing = true;
    fakeApi(
      routes({
        [CATALOG_URL]: () => (failing ? apiError(500, 'internal_error') : json(DEMO_CATALOG)),
      }),
    );
    const storefront = useStorefrontStore();

    await storefront.load();
    expect(storefront.status).toBe('error');

    failing = false;
    await storefront.load();
    expect(storefront.status).toBe('ready');
  });
});

describe('reloadCatalog', () => {
  it('troca só o cardápio', async () => {
    const changed = structuredClone(DEMO_CATALOG);
    changed.settings.pricingRule = 'average';
    let current = DEMO_CATALOG;
    const fetch = fakeApi(routes({ [CATALOG_URL]: () => json(current) }));
    const storefront = useStorefrontStore();
    await storefront.load();
    const { store } = storefront;
    fetch.mockClear();

    current = changed;
    await storefront.reloadCatalog();

    expect(fetch.mock.calls.map(([url]) => url)).toEqual([
      '/api/public/stores/by-host/forno-alto.loja.localhost/pizza/catalog',
    ]);
    expect(storefront.catalog).toEqual(changed);
    expect(storefront.store).toBe(store);
    expect(storefront.status).toBe('ready');
  });
});

describe('reloadProducts', () => {
  it('S13: troca só os produtos', async () => {
    const changed = structuredClone(DEMO_PRODUCT_CATALOG);
    changed.categories[0]!.products[0]!.soldOut = true;
    let current = DEMO_PRODUCT_CATALOG;
    const fetch = fakeApi(routes({ [PRODUCTS_URL]: () => json(current) }));
    const storefront = useStorefrontStore();
    await storefront.load();
    const { store, catalog } = storefront;
    fetch.mockClear();

    current = changed;
    await storefront.reloadProducts();

    expect(fetch.mock.calls.map(([url]) => url)).toEqual([
      '/api/public/stores/by-host/forno-alto.loja.localhost/products/catalog',
    ]);
    expect(storefront.products).toEqual(changed);
    expect(storefront.catalog).toBe(catalog);
    expect(storefront.store).toBe(store);
    expect(storefront.status).toBe('ready');
  });
});

describe('cardápio novo (spec 013)', () => {
  it('load preenche o menu', async () => {
    fakeApi(routes({ [MENU_URL]: () => json(DEMO_MENU) }));
    const storefront = useStorefrontStore();

    await storefront.load();

    expect(storefront.menu).toEqual(DEMO_MENU);
    expect(storefront.status).toBe('ready');
  });

  it('uma falha no menu não derruba a loja: o menu fica nulo', async () => {
    fakeApi(routes({ [MENU_URL]: () => apiError(500, 'internal_error') }));
    const storefront = useStorefrontStore();

    await storefront.load();

    expect(storefront.status).toBe('ready');
    expect(storefront.menu).toBeNull();
    expect(storefront.catalog).toEqual(DEMO_CATALOG);
  });

  it('um 404 só no menu também não vira not-found', async () => {
    fakeApi(routes({ [MENU_URL]: () => apiError(404, 'not_found') }));
    const storefront = useStorefrontStore();

    await storefront.load();

    expect(storefront.status).toBe('ready');
  });

  it('reloadMenu troca só o menu', async () => {
    const changed = structuredClone(DEMO_MENU);
    changed.categories[0]!.products[0]!.soldOut = true;
    let current = DEMO_MENU;
    const fetch = fakeApi(routes({ [MENU_URL]: () => json(current) }));
    const storefront = useStorefrontStore();
    await storefront.load();
    const { store, catalog } = storefront;
    fetch.mockClear();

    current = changed;
    await storefront.reloadMenu();

    expect(fetch.mock.calls.map(([url]) => url)).toEqual([
      '/api/public/stores/by-host/forno-alto.loja.localhost/menu',
    ]);
    expect(storefront.menu).toEqual(changed);
    expect(storefront.catalog).toBe(catalog);
    expect(storefront.store).toBe(store);
  });
});
