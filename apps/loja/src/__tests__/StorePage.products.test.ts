// A página da loja com produtos, destaques e esgotados (spec 004, 14.3: L1, L2, L3, L5, L6).
import type { PublicPizzaCatalog, PublicProductCatalog } from '@foodflow/contracts';
import { Screen } from 'quasar';
import type { App } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import StorePage from '../pages/StorePage.vue';
import {
  DEMO_CATALOG,
  DEMO_PRODUCT_CATALOG,
  FLAVOR,
  FORNO_ALTO_STORE,
} from '@foodflow/store-core/testing';
import { all, fakeApi, get, json, mountPage, settle, text, setMobile } from './helpers';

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
  const mounted = await mountPage(StorePage);
  app = mounted.app;
}

// Um componente não registrado só gera aviso: sem isto, o teste passaria sem montá-lo.
// Sem itens, o celular não mostra a sacola: a lista de títulos fica a de antes.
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

/** O nome acessível do card: o texto do elemento do aria-labelledby. */
const accessibleName = (element: HTMLElement) =>
  text(document.getElementById(element.getAttribute('aria-labelledby') ?? '') ?? element);

const h2s = () => all('h2').map((heading) => text(heading));

/** O DEMO_CATALOG com a Calabresa em destaque (e, se pedido, esgotada). */
function pizzaWithFeatured(soldOut = false): PublicPizzaCatalog {
  const catalog = structuredClone(DEMO_CATALOG);
  const calabresa = catalog.flavors.find((flavor) => flavor.id === FLAVOR.calabresa)!;
  calabresa.featured = true;
  calabresa.soldOut = soldOut;
  return catalog;
}

const products = () => structuredClone(DEMO_PRODUCT_CATALOG);

const cardIn = (region: string) =>
  all(`section[aria-labelledby]`)
    .find((section) => text(get('h2', section)) === region)!
    .querySelectorAll<HTMLElement>('button');

describe('ordem da página', () => {
  it('L1: destaques, pizzas, categorias e unidades, nessa ordem', async () => {
    await openStore({ pizza: pizzaWithFeatured(), products: products() });

    expect(h2s()).toEqual([
      'Destaques',
      'Pizzas',
      'Pizzas doces',
      'Refrigerantes',
      'Sobremesas',
      'Lanches',
      'Nossas unidades',
      'Matriz',
    ]);
    // Coca-Cola está em destaque no fixture: aparece nos destaques e em Refrigerantes.
    expect(all('button').filter((b) => accessibleName(b) === 'Coca-Cola')).toHaveLength(2);
    expect(cardIn('Destaques')).toHaveLength(1);
  });

  it('L6: sem produtos nem destaques, a página é a de hoje', async () => {
    await openStore();

    expect(h2s()).toEqual(['Pizzas', 'Pizzas doces', 'Nossas unidades', 'Matriz']);
  });
});

describe('produto esgotado', () => {
  it('L2: com as duas variações esgotadas, o cartão tem o selo e não abre o diálogo', async () => {
    const catalog = products();
    catalog.categories[0]!.products[0]!.variants.forEach((variant) => (variant.soldOut = true));
    await openStore({ products: catalog });

    const [card] = cardIn('Refrigerantes');
    expect(text(card)).toContain('Esgotado hoje');
    expect(card!.getAttribute('aria-disabled') === 'true').toBe(true);

    card!.click();
    await settle();
    expect(all('[role="dialog"]')).toHaveLength(0);
  });

  it('L3: variação única mostra o preço direto, sem "a partir de"', async () => {
    await openStore({ products: products() });

    const [pudim] = cardIn('Sobremesas');
    expect(text(pudim)).toContain('R$ 12,00');
    expect(text(pudim)).not.toContain('a partir de');
    const [coca] = cardIn('Refrigerantes');
    expect(text(coca)).toContain('a partir de R$ 6,00');
  });

  it('L5: sabor esgotado, na lista e no destaque, tem o selo e não é link', async () => {
    await openStore({ pizza: pizzaWithFeatured(true), products: products() });

    const link = `a[href="/montar?sabor=${FLAVOR.calabresa}"]`;
    expect(all(link)).toHaveLength(0);
    const blocks = all('[aria-disabled="true"]').filter((block) =>
      text(block).startsWith('Calabresa'),
    );
    // Um na lista de pizzas e um nos destaques.
    expect(blocks).toHaveLength(2);
    blocks.forEach((block) => {
      expect(text(block)).toContain('Esgotado hoje');
      expect(block.tagName).not.toBe('A');
    });
  });
});
