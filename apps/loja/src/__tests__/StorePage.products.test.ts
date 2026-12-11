// A página da loja com produtos, destaques e esgotados (spec 004, 14.3: L1, L2, L3, L5, L6;
// spec 013, seção 9: no cardápio novo).
import type { PublicMenu } from '@foodflow/contracts';
import { Screen } from 'quasar';
import type { App } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import StorePage from '../pages/StorePage.vue';
import { DEMO_CATALOG, DEMO_MENU, FORNO_ALTO_STORE, MENU_ID } from '@foodflow/store-core/testing';
import { all, fakeApi, get, json, mountPage, settle, text, setMobile } from './helpers';

let app: App | undefined;

async function openStore(menu: PublicMenu = DEMO_MENU) {
  fakeApi({
    '/by-host/forno-alto.loja.localhost': () => json(FORNO_ALTO_STORE),
    '/pizza/catalog': () => json(DEMO_CATALOG),
    '/menu': () => json(menu),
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

const productIn = (menu: PublicMenu, id: string) =>
  menu.categories.flatMap((category) => category.products).find((product) => product.id === id)!;

/** O DEMO_MENU com a Calabresa em destaque (e, se pedido, esgotada) e a Coca-Cola em destaque. */
function menuWithFeatured(soldOut = false): PublicMenu {
  const menu = structuredClone(DEMO_MENU);
  const calabresa = productIn(menu, MENU_ID.calabresa);
  calabresa.featured = true;
  calabresa.soldOut = soldOut;
  productIn(menu, MENU_ID.coca).featured = true;
  return menu;
}

const cardIn = (region: string) =>
  all(`section[aria-labelledby]`)
    .find((section) => text(get('h2', section)) === region)!
    .querySelectorAll<HTMLElement>('a, button');

describe('ordem da página', () => {
  it('L1: destaques, categorias e unidades, nessa ordem', async () => {
    await openStore(menuWithFeatured());

    expect(h2s()).toEqual([
      'Destaques',
      'Salgadas',
      'Doces',
      'Bebidas',
      'Lanches',
      'Combos',
      'Nossas unidades',
      'Matriz',
    ]);
    // Calabresa e Coca-Cola estão em destaque: aparecem lá e na categoria deles.
    expect(all('a, button').filter((b) => accessibleName(b) === 'Coca-Cola')).toHaveLength(2);
    expect(all('a, button').filter((b) => accessibleName(b) === 'Calabresa')).toHaveLength(2);
    expect(cardIn('Destaques')).toHaveLength(2);
  });

  it('K1 (C6): os destaques vêm primeiro na categoria, e o resto pelo nome em pt-BR', async () => {
    const menu = structuredClone(DEMO_MENU);
    const salgadas = menu.categories[0]!;
    // O servidor já entrega na ordem da 4.3: aqui só se confere que a loja não reordena.
    salgadas.products = [
      productIn(menu, MENU_ID.parma),
      productIn(menu, MENU_ID.calabresa),
      productIn(menu, MENU_ID.frango),
    ];
    productIn(menu, MENU_ID.parma).featured = true;
    await openStore(menu);

    const names = [...cardIn('Salgadas')].map(accessibleName);
    expect(names).toEqual(['Parma e rúcula', 'Calabresa', 'Frango com catupiry']);
  });

  it('L6: sem destaques, a página não tem a faixa', async () => {
    await openStore();

    expect(h2s()).not.toContain('Destaques');
  });
});

describe('produto esgotado', () => {
  it('L2: com todas as variações esgotadas, o cartão tem o selo e não abre a página do produto', async () => {
    const menu = structuredClone(DEMO_MENU);
    productIn(menu, MENU_ID.coca).variants.forEach((variant) => (variant.soldOut = true));
    await openStore(menu);

    const [card] = cardIn('Bebidas');
    expect(text(card)).toContain('Esgotado hoje');
    expect(card!.getAttribute('aria-disabled') === 'true').toBe(true);

    card!.click();
    await settle();
    expect(all('[role="dialog"]')).toHaveLength(0);
  });

  it('L3: variação única mostra o preço direto, sem "a partir de"', async () => {
    await openStore();

    const [bacon] = cardIn('Lanches');
    expect(text(bacon)).toContain('R$ 32,00');
    expect(text(bacon)).not.toContain('a partir de');
    const [coca] = cardIn('Bebidas');
    expect(text(coca)).toContain('a partir de R$ 6,00');
  });

  it('L5: produto de grade esgotado, na lista e no destaque, tem o selo e não é link', async () => {
    await openStore(menuWithFeatured(true));

    const link = `a[href="/montar?produto=${MENU_ID.calabresa}"]`;
    expect(all(link)).toHaveLength(0);
    const blocks = all('[aria-disabled="true"]').filter((block) =>
      text(block).startsWith('Calabresa'),
    );
    // Um na categoria e um nos destaques.
    expect(blocks).toHaveLength(2);
    blocks.forEach((block) => {
      expect(text(block)).toContain('Esgotado hoje');
      expect(block.tagName).not.toBe('A');
    });
  });
});
