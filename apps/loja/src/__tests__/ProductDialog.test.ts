// O diálogo do produto, aberto pela página da loja (spec 004, 14.3: L3b, L4, L4b, L4c, L4d).
import { quoteProduct } from '@foodflow/product-pricing';
import { Screen } from 'quasar';
import type { App } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import StorePage from '../pages/StorePage.vue';
import {
  DEMO_CATALOG,
  DEMO_PRODUCT_CATALOG,
  FORNO_ALTO_STORE,
  PRODUCT_ID as ID,
  apiError,
  fakeApi,
  json,
} from '@foodflow/store-core/testing';
import { all, get, mountPage, settle, text, setMobile } from './helpers';

let app: App | undefined;

async function openStore(quote?: () => Response, catalog = DEMO_PRODUCT_CATALOG) {
  fakeApi({
    '/by-host/forno-alto.loja.localhost': () => json(FORNO_ALTO_STORE),
    '/pizza/catalog': () => json(DEMO_CATALOG),
    '/products/catalog': () => json(catalog),
    ...(quote ? { '/products/quote': quote } : {}),
  });
  app = (await mountPage(StorePage)).app;
}

// Um componente não registrado só gera aviso: sem isto, o teste passaria sem montá-lo.
const wide = Screen.lt.md;
let warnings: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  // A barra do carrinho só existe no celular.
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

async function click(element: HTMLElement) {
  element.click();
  await settle();
}

/** O cartão do produto na sua categoria (a Coca-Cola também está nos destaques). */
function card(region: string, name: string) {
  const section = all('section[aria-labelledby]').find(
    (candidate) => text(get('h2', candidate)) === region,
  )!;
  // O nome acessível (aria-labelledby): sem foto, o texto do botão começa pela inicial.
  return [...section.querySelectorAll<HTMLElement>('button')].find(
    (b) => text(document.getElementById(b.getAttribute('aria-labelledby') ?? '') ?? b) === name,
  )!;
}

const open = (region: string, name: string) => click(card(region, name));
const dialog = () => get('[role="dialog"]');
const addButton = () => all('button', dialog()).find((b) => text(b).startsWith('Adicionar'))!;
const isDisabled = (element: HTMLElement) =>
  element.hasAttribute('disabled') || element.getAttribute('aria-disabled') === 'true';
const radio = (name: string) =>
  all('[role="radio"]', dialog()).find((r) => text(r).startsWith(name))!;

describe('abrir o produto', () => {
  it('L3b: o Pudim (variação única) não tem a escolha de tamanho', async () => {
    await openStore();
    await open('Sobremesas', 'Pudim');

    expect(text(get('h2', dialog()))).toBe('Pudim');
    expect(all('[role="radiogroup"][aria-label="Tamanho"]', dialog())).toHaveLength(0);
    expect(text(dialog())).toContain('Calda extra');
    expect(text(dialog())).toContain('Opcional');
  });

  it('a Coca-Cola mostra o tamanho, com o preço de cada variação', async () => {
    await openStore();
    await open('Refrigerantes', 'Coca-Cola');

    const group = get('[role="radiogroup"][aria-label="Tamanho"]', dialog());
    expect(all('[role="radio"]', group).map((r) => text(r))).toEqual([
      'Lata 350 ml · R$ 6,00',
      '2 L · R$ 14,00',
    ]);
  });
});

describe('escolhas', () => {
  it('L4: o X-Bacon só habilita "Adicionar" depois do ponto, e mostra o total', async () => {
    await openStore();
    await open('Lanches', 'X-Bacon');

    expect(text(dialog())).toContain('Escolha 1');
    expect(isDisabled(addButton())).toBe(true);

    await click(radio('Ao ponto'));

    expect(isDisabled(addButton())).toBe(false);
    expect(text(addButton())).toBe('Adicionar R$ 32,00');
  });

  it('L4d: a opção esgotada fica desabilitada e com o selo', async () => {
    const catalog = structuredClone(DEMO_PRODUCT_CATALOG);
    catalog.optionGroups.find((group) => group.id === ID.doneGroup)!.items[0]!.soldOut = true;
    await openStore(undefined, catalog);
    await open('Lanches', 'X-Bacon');

    const rare = radio('Mal passado');
    expect(isDisabled(rare)).toBe(true);
    expect(text(rare)).toContain('Esgotado hoje');
    expect(isDisabled(radio('Ao ponto'))).toBe(false);
  });
});

describe('adicionar', () => {
  const quoteOf = (variantId: string) => {
    const result = quoteProduct(DEMO_PRODUCT_CATALOG, {
      productId: ID.coke,
      variantId,
      options: [],
      quantity: 1,
    });
    if (!result.ok) throw new Error(result.error);
    return result.quote;
  };

  it('L4b: o servidor confirma o preço, o diálogo fecha e a barra conta o item', async () => {
    await openStore(() => json(quoteOf(ID.coke2l)));
    await open('Refrigerantes', 'Coca-Cola');
    await click(radio('2 L'));
    expect(text(addButton())).toBe('Adicionar R$ 14,00');

    await click(addButton());

    await vi.waitFor(() => {
      expect(all('[role="dialog"]')).toHaveLength(0);
    });
    expect(text(get('footer'))).toBe('1Ver carrinhoR$ 14,00');
  });

  it('L4c: 422 variant_sold_out mantém o diálogo aberto, com a mensagem em alerta', async () => {
    await openStore(() => apiError(422, 'variant_sold_out'));
    await open('Refrigerantes', 'Coca-Cola');

    await click(addButton());

    await vi.waitFor(() => {
      expect(text(get('[role="alert"]'))).toBe('O cardápio mudou. Revise o produto.');
    });
    expect(text(dialog())).toContain('Coca-Cola');
    expect(all('footer')).toHaveLength(0);
  });
});
