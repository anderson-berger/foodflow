// O diálogo do produto, aberto pela página da loja (spec 004, 14.3: L3b, L4, L4b, L4c, L4d).
import { quoteProduct } from '@foodflow/product-pricing';
import { useStorefrontStore } from '@foodflow/store-core';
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
// A barra de ação: desabilitada, mostra o motivo no lugar de "Adicionar".
const addButton = () => get('footer button', dialog());
const choice = (name: string) =>
  all('label', dialog()).find(
    (l) => l.querySelector('input[type="radio"]') && text(l).startsWith(name),
  )!;
const input = (name: string) => get('input', choice(name)) as HTMLInputElement;
const isDisabled = (element: HTMLElement) =>
  element.hasAttribute('disabled') || element.getAttribute('aria-disabled') === 'true';

describe('abrir o produto', () => {
  it('L3b: o Pudim (variação única) não tem a escolha de tamanho', async () => {
    await openStore();
    await open('Sobremesas', 'Pudim');

    expect(text(get('h2', dialog()))).toBe('Pudim');
    expect(
      all('fieldset', dialog()).filter((f) => text(get('legend', f)) === 'Tamanho'),
    ).toHaveLength(0);
    expect(text(dialog())).toContain('Calda extra');
    expect(text(dialog())).toContain('Opcional');
  });

  it('a Coca-Cola mostra o tamanho, com o preço de cada variação', async () => {
    await openStore();
    await open('Refrigerantes', 'Coca-Cola');

    const group = all('fieldset', dialog()).find((f) => text(get('legend', f)) === 'Tamanho')!;
    const cards = all('label', group);
    expect(cards).toHaveLength(2);
    expect(text(cards[0])).toContain('Lata 350 ml');
    expect(text(cards[0])).toContain('R$ 6,00');
    expect(text(cards[1])).toContain('2 L');
    expect(text(cards[1])).toContain('R$ 14,00');
  });
});

describe('escolhas', () => {
  it('L4: o X-Bacon só habilita "Adicionar" depois do ponto, e mostra o total', async () => {
    await openStore();
    await open('Lanches', 'X-Bacon');

    expect(text(dialog())).toContain('Escolha 1');
    expect(isDisabled(addButton())).toBe(true);
    expect(text(addButton())).toBe('Escolha 1 em Ponto');

    await click(input('Ao ponto'));

    expect(isDisabled(addButton())).toBe(false);
    expect(text(addButton())).toContain('Adicionar');
    expect(text(addButton())).toContain('R$ 32,00');
  });

  it('P5: o grupo de várias escolhas cheio desabilita os outros, com "Limite atingido"', async () => {
    await openStore();
    await open('Lanches', 'X-Bacon');
    const extras = all('fieldset', dialog()).find((f) => text(get('legend', f)) === 'Adicionais')!;
    const boxes = all('input[type="checkbox"]', extras) as HTMLInputElement[];
    expect(boxes.length).toBeGreaterThan(2);

    await click(boxes[0]!);
    await click(boxes[1]!);

    expect(boxes.slice(2).every((box) => box.disabled)).toBe(true);
    expect(boxes[0]!.disabled).toBe(false);
    expect(text(extras)).toContain('Limite atingido');
  });

  it('L4d: a opção esgotada fica desabilitada e com o selo', async () => {
    const catalog = structuredClone(DEMO_PRODUCT_CATALOG);
    catalog.optionGroups.find((group) => group.id === ID.doneGroup)!.items[0]!.soldOut = true;
    await openStore(undefined, catalog);
    await open('Lanches', 'X-Bacon');

    expect(input('Mal passado').disabled).toBe(true);
    expect(text(choice('Mal passado'))).toContain('Esgotado');
    expect(input('Ao ponto').disabled).toBe(false);
  });
});

describe('barra desabilitada', () => {
  it('B10: a variação escolhida esgotou com o diálogo aberto: "Indisponível no momento"', async () => {
    await openStore();
    await open('Refrigerantes', 'Coca-Cola');
    expect(text(addButton())).toContain('Adicionar');

    // A loja relê o cardápio e a lata, que estava escolhida, esgotou.
    const catalog = structuredClone(DEMO_PRODUCT_CATALOG);
    catalog.categories
      .flatMap((c) => c.products)
      .find((p) => p.name === 'Coca-Cola')!.variants[0]!.soldOut = true;
    fakeApi({ '/products/catalog': () => json(catalog) });
    await useStorefrontStore().reloadProducts();
    await settle();

    expect(isDisabled(addButton())).toBe(true);
    expect(text(addButton())).toBe('Indisponível no momento');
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
    await click(input('2 L'));
    expect(text(addButton())).toContain('R$ 14,00');

    await click(addButton());

    await vi.waitFor(() => {
      expect(all('[role="dialog"]')).toHaveLength(0);
    });
    expect(text(get('footer'))).toBe('1Ver carrinhoR$ 14,00');
  });

  it('P6: a quantidade 3 mostra "Adicionar · 3" e o total, e o item vai ao carrinho com 3', async () => {
    const result = quoteProduct(DEMO_PRODUCT_CATALOG, {
      productId: ID.coke,
      variantId: ID.coke2l,
      options: [],
      quantity: 3,
    });
    if (!result.ok) throw new Error(result.error);
    await openStore(() => json(result.quote));
    await open('Refrigerantes', 'Coca-Cola');
    await click(input('2 L'));
    const more = all('button', dialog()).find((b) => b.getAttribute('aria-label') === 'Aumentar')!;
    await click(more);
    await click(more);

    expect(text(addButton())).toContain('Adicionar · 3');
    expect(text(addButton())).toContain('R$ 42,00');

    await click(addButton());

    await vi.waitFor(() => {
      expect(all('[role="dialog"]')).toHaveLength(0);
    });
    // A barra conta as linhas (1); o total prova a quantidade 3.
    expect(text(get('footer'))).toBe('1Ver carrinhoR$ 42,00');
    const quote = vi
      .mocked<(url: string, init?: RequestInit) => Promise<Response>>(fetch)
      .mock.calls.find(([url]) => url.endsWith('/products/quote'));
    expect(JSON.parse(quote?.[1]?.body as string)).toMatchObject({ quantity: 3 });
  });

  it('P9: o botão Fechar fecha a camada sem adicionar', async () => {
    await openStore();
    await open('Refrigerantes', 'Coca-Cola');

    await click(all('button', dialog()).find((b) => b.getAttribute('aria-label') === 'Fechar')!);

    await vi.waitFor(() => {
      expect(all('[role="dialog"]')).toHaveLength(0);
    });
    expect(all('footer')).toHaveLength(0);
  });

  it('L4c: 422 variant_sold_out mantém o diálogo aberto, com a mensagem em alerta', async () => {
    await openStore(() => apiError(422, 'variant_sold_out'));
    await open('Refrigerantes', 'Coca-Cola');

    await click(addButton());

    await vi.waitFor(() => {
      expect(text(get('[role="alert"]'))).toBe('O cardápio mudou. Revise o produto.');
    });
    expect(text(dialog())).toContain('Coca-Cola');
    // A camada tem o seu próprio footer: a barra do carrinho é o que fica de fora dela.
    expect(all('footer').filter((footer) => !dialog().contains(footer))).toHaveLength(0);
  });
});
