import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useStorefrontStore } from '../src/index.js';
import {
  DEMO_MENU,
  FORNO_ALTO_STORE,
  apiError,
  fakeApi,
  json,
  type FakeRoutes,
} from '../testing/index.js';

const STORE_URL = '/by-host/forno-alto.loja.localhost';
const MENU_URL = '/menu';

const routes = (overrides: FakeRoutes = {}): FakeRoutes => ({
  [STORE_URL]: () => json(FORNO_ALTO_STORE),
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
    ]);
    expect(storefront.status).toBe('ready');
    expect(storefront.store).toEqual(FORNO_ALTO_STORE);
  });

  it('não chama de novo quando já está pronta', async () => {
    const fetch = fakeApi(routes());
    const storefront = useStorefrontStore();

    await storefront.load();
    await storefront.load();

    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('404 na loja → not-found', async () => {
    fakeApi(routes({ [STORE_URL]: () => apiError(404, 'not_found') }));
    const storefront = useStorefrontStore();

    await storefront.load();

    expect(storefront.status).toBe('not-found');
  });

  it('outro erro → error, e dá para tentar de novo', async () => {
    let failing = true;
    fakeApi(
      routes({
        [STORE_URL]: () => (failing ? apiError(500, 'internal_error') : json(FORNO_ALTO_STORE)),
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
    const { store } = storefront;
    fetch.mockClear();

    current = changed;
    await storefront.reloadMenu();

    expect(fetch.mock.calls.map(([url]) => url)).toEqual([
      '/api/public/stores/by-host/forno-alto.loja.localhost/menu',
    ]);
    expect(storefront.menu).toEqual(changed);
    expect(storefront.store).toBe(store);
  });
});
