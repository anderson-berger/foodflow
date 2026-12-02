import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useStorefrontStore } from '../stores/storefront';
import { DEMO_CATALOG, FORNO_ALTO_STORE } from '@foodflow/store-core/testing';
import { apiError, fakeApi, json, type FakeRoutes } from './helpers';

const STORE_URL = '/by-host/forno-alto.loja.localhost';
const CATALOG_URL = '/pizza/catalog';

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
      '/api/public/stores/by-host/forno-alto.loja.localhost/pizza/catalog',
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

    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it.each([STORE_URL, CATALOG_URL])('404 em %s → not-found', async (url) => {
    fakeApi(routes({ [url]: () => apiError(404, 'not_found') }));
    const storefront = useStorefrontStore();

    await storefront.load();

    expect(storefront.status).toBe('not-found');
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
