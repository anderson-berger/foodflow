// A página da loja com logo, capa e fotos (spec 007, loja/imagens: L1 a L7).
import type { PublicMenu, PublicStore } from '@foodflow/contracts';
import type { App } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import StorePage from '../pages/StorePage.vue';
import { DEMO_CATALOG, DEMO_MENU, FORNO_ALTO_STORE, MENU_ID } from '@foodflow/store-core/testing';
import { all, fakeApi, get, json, mountPage, text } from './helpers';

let app: App | undefined;

const LOGO = '/img/t/forno-alto/logo.webp';
const COVER = '/img/t/forno-alto/cover.webp';
const PHOTO = '/img/t/forno-alto/foto.webp';

async function openStore({
  store = FORNO_ALTO_STORE,
  menu = DEMO_MENU,
}: { store?: PublicStore; menu?: PublicMenu } = {}) {
  fakeApi({
    '/by-host/forno-alto.loja.localhost': () => json(store),
    '/pizza/catalog': () => json(DEMO_CATALOG),
    '/menu': () => json(menu),
  });
  const mounted = await mountPage(StorePage);
  app = mounted.app;
}

let warnings: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  warnings = vi.spyOn(console, 'warn');
});
afterEach(() => {
  app?.unmount();
  document.body.innerHTML = '';
  expect(warnings).not.toHaveBeenCalled();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const storeWith = (appearance: Partial<PublicStore['appearance']>): PublicStore => ({
  ...structuredClone(FORNO_ALTO_STORE),
  appearance: { ...FORNO_ALTO_STORE.appearance, ...appearance },
});

/** O DEMO_MENU com a foto e o destaque postos nos produtos pedidos. */
function menuWith(photoOf: string[], featuredOf: string[] = []): PublicMenu {
  const menu = structuredClone(DEMO_MENU);
  for (const product of menu.categories.flatMap((category) => category.products)) {
    product.photoUrl = photoOf.includes(product.id) ? PHOTO : null;
    product.featured = featuredOf.includes(product.id);
  }
  return menu;
}

const section = (title: string) =>
  all('section').find((element) => element.querySelector('h2')?.textContent === title)!;

const cards = (title: string) => all('button', section(title));

describe('topo', () => {
  it('L1: sem logo nem capa, a sigla e nenhum img no header', async () => {
    await openStore();

    expect(all('header img')).toHaveLength(0);
    expect(text(all('header [aria-hidden="true"]')[0])).toBe('FA');
  });

  it('L2: com logo, o img no lugar da sigla', async () => {
    await openStore({ store: storeWith({ logoUrl: LOGO }) });

    const img = get('header img');
    expect(img.getAttribute('src')).toBe(LOGO);
    expect(img.getAttribute('alt')).toBe('');
    expect(img.hasAttribute('loading')).toBe(false);
    expect(all('header [aria-hidden="true"]').map((el) => text(el))).not.toContain('FA');
  });

  it('L3: com capa, o img de capa antes do nome; nome e estado seguem', async () => {
    await openStore({ store: storeWith({ coverUrl: COVER }) });

    const img = get('header img');
    expect(img.getAttribute('src')).toBe(COVER);
    const name = get('header h1');
    expect(img.compareDocumentPosition(name) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(text(name)).toBe(FORNO_ALTO_STORE.storeName);
    expect(text(get('header')).length).toBeGreaterThan(text(name).length);
    expect(text(all('header [aria-hidden="true"]')[0])).toBe('FA');
  });
});

describe('fotos', () => {
  it('L4: o produto com photoUrl tem o img; o sem foto, nenhum', async () => {
    await openStore({ menu: menuWith([MENU_ID.coca]) });

    const [coke] = cards('Bebidas');
    const img = get('img', coke);
    expect(img.getAttribute('src')).toBe(PHOTO);
    expect(img.getAttribute('alt')).toBe('');
    expect(img.getAttribute('loading')).toBe('lazy');
    const [bacon] = cards('Lanches');
    expect(all('img', bacon)).toHaveLength(0);
  });

  it('L5: o produto de grade com photoUrl troca o desenho pelo img; o sem foto mantém o desenho', async () => {
    await openStore({ menu: menuWith([MENU_ID.calabresa]) });

    const items = all('a', section('Salgadas'));
    const calabresa = items.find((item) => text(item).startsWith('Calabresa'))!;
    const img = get('img', calabresa);
    expect(img.getAttribute('src')).toBe(PHOTO);
    expect(img.getAttribute('loading')).toBe('lazy');
    expect(all('svg[role="img"]', calabresa)).toHaveLength(0);
    const other = items.find((item) => !text(item).startsWith('Calabresa'))!;
    expect(all('img', other)).toHaveLength(0);
    expect(all('svg[role="img"]', other)).toHaveLength(1);
  });

  it('L6: o produto de grade em destaque com photoUrl tem o img; sem foto, nenhum', async () => {
    await openStore({ menu: menuWith([MENU_ID.calabresa], [MENU_ID.calabresa]) });
    const featured = () => all('a', section('Destaques'));
    expect(featured()).toHaveLength(1);
    expect(get('img', featured()[0]).getAttribute('src')).toBe(PHOTO);

    app?.unmount();
    document.body.innerHTML = '';
    await openStore({ menu: menuWith([], [MENU_ID.calabresa]) });
    expect(featured()).toHaveLength(1);
    expect(all('img', featured()[0])).toHaveLength(0);
  });

  it('L7: o produto sem grade em destaque com photoUrl mostra a foto', async () => {
    await openStore({ menu: menuWith([MENU_ID.coca], [MENU_ID.coca]) });

    const [card] = cards('Destaques');
    expect(get('img', card).getAttribute('src')).toBe(PHOTO);
  });
});
