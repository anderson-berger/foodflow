// A página do produto, aberta pela página da loja (spec 013, seção 9; C5): produto sem grade,
// combo e produto de grade sem divisão. Só o fetch é falso.
import type { MenuItemInput, PublicMenu } from '@foodflow/contracts';
import { quoteItem } from '@foodflow/menu-pricing';
import { useStorefrontStore } from '@foodflow/store-core';
import { Screen } from 'quasar';
import type { App } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import StorePage from '../pages/StorePage.vue';
import {
  DEMO_CATALOG,
  DEMO_MENU,
  FORNO_ALTO_STORE,
  MENU_ID as ID,
  apiError,
  fakeApi,
  json,
} from '@foodflow/store-core/testing';
import { all, get, mountPage, settle, text, setMobile } from './helpers';

let app: App | undefined;

async function openStore(quote?: () => Response, menu: PublicMenu = DEMO_MENU) {
  fakeApi({
    '/by-host/forno-alto.loja.localhost': () => json(FORNO_ALTO_STORE),
    '/pizza/catalog': () => json(DEMO_CATALOG),
    '/menu': () => json(menu),
    ...(quote ? { '/menu/quote': quote } : {}),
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

const productIn = (menu: PublicMenu, id: string) =>
  menu.categories.flatMap((category) => category.products).find((product) => product.id === id)!;

/** O cartão do produto na sua categoria (a Coca-Cola também pode estar nos destaques). */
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
const legends = () => all('fieldset', dialog()).map((f) => text(get('legend', f)));

const quoteOf = (value: MenuItemInput) => {
  const result = quoteItem(DEMO_MENU, value);
  if (!result.ok) throw new Error(result.error);
  return result.quote;
};

describe('produto sem grade', () => {
  it('a variação única esconde o rótulo: só o grupo de opções', async () => {
    await openStore();
    await open('Lanches', 'X-Bacon');

    expect(text(get('h2', dialog()))).toBe('X-Bacon');
    expect(legends()).toEqual(['Ponto da carne', 'Adicionais do lanche']);
  });

  it('a Coca-Cola mostra a variação, com o preço de cada uma', async () => {
    await openStore();
    await open('Bebidas', 'Coca-Cola');

    const group = all('fieldset', dialog()).find((f) => text(get('legend', f)) === 'Variação')!;
    const cards = all('label', group);
    expect(cards).toHaveLength(2);
    expect(text(cards[0])).toContain('350 ml');
    expect(text(cards[0])).toContain('R$ 6,00');
    expect(text(cards[1])).toContain('2 L');
    expect(text(cards[1])).toContain('R$ 14,00');
  });

  it('L4: o X-Bacon só habilita "Adicionar" depois do ponto, e mostra o total', async () => {
    await openStore();
    await open('Lanches', 'X-Bacon');

    expect(text(dialog())).toContain('Escolha 1');
    expect(isDisabled(addButton())).toBe(true);
    expect(text(addButton())).toBe('Escolha 1 em Ponto da carne');

    await click(input('Ao ponto'));

    expect(isDisabled(addButton())).toBe(false);
    expect(text(addButton())).toContain('Adicionar');
    expect(text(addButton())).toContain('R$ 32,00');
  });

  it('P5: o grupo de caixas cheio desabilita as outras, com "Limite atingido"', async () => {
    const menu = structuredClone(DEMO_MENU);
    const group = menu.optionGroups.find((candidate) => candidate.id === ID.addonsGroup)!;
    group.maxSelect = 2;
    group.items.push({
      ...group.items[0]!,
      id: '00000000-0000-7000-a000-000000000098',
      name: 'Alface',
    });
    await openStore(undefined, menu);
    await open('Lanches', 'X-Bacon');
    const extras = all('fieldset', dialog()).find(
      (f) => text(get('legend', f)) === 'Adicionais do lanche',
    )!;
    const boxes = all('input[type="checkbox"]', extras) as HTMLInputElement[];
    expect(boxes).toHaveLength(3);

    await click(boxes[0]!);
    await click(boxes[1]!);

    expect(boxes[2]!.disabled).toBe(true);
    expect(boxes[0]!.disabled).toBe(false);
    expect(text(extras)).toContain('Limite atingido');
  });

  it('L4d: a opção esgotada fica desabilitada e com o selo', async () => {
    const menu = structuredClone(DEMO_MENU);
    menu.optionGroups.find((group) => group.id === ID.pontoGroup)!.items[0]!.soldOut = true;
    await openStore(undefined, menu);
    await open('Lanches', 'X-Bacon');

    expect(input('Mal passado').disabled).toBe(true);
    expect(text(choice('Mal passado'))).toContain('Esgotado');
    expect(input('Ao ponto').disabled).toBe(false);
  });
});

describe('combo', () => {
  it('mostra "Produto Variação" e o acréscimo, e a opção esgotada aparece esgotada (C5)', async () => {
    const menu = structuredClone(DEMO_MENU);
    menu.optionGroups.find((group) => group.id === ID.bebidaGroup)!.items[0]!.soldOut = true;
    await openStore(undefined, menu);
    await open('Combos', 'Combo X-Burger');

    // A variação única esconde o rótulo; sobra o grupo da bebida.
    expect(legends()).toEqual(['Escolha a bebida']);
    expect(text(choice('Coca-Cola 350 ml'))).toContain('Esgotado');
    expect(input('Coca-Cola 350 ml').disabled).toBe(true);
    expect(text(choice('Coca-Cola 2 L'))).toContain('+ R$ 8,00');
    expect(text(addButton())).toBe('Escolha 1 em Escolha a bebida');

    await click(input('Coca-Cola 2 L'));

    expect(text(addButton())).toContain('R$ 46,00');
  });
});

describe('produto de grade sem divisão', () => {
  /** A grade sem divisão: todos os tamanhos com uma parte só. */
  function menuWithoutDivision(): PublicMenu {
    const menu = structuredClone(DEMO_MENU);
    menu.grids[0]!.sizes.forEach((size) => (size.maxParts = 1));
    return menu;
  }

  it('abre a página do produto, com o tamanho no lugar da variação', async () => {
    await openStore(undefined, menuWithoutDivision());
    // Sem divisão, o card é um botão e não um link para o montador.
    expect(all('a[href^="/montar"]')).toHaveLength(0);
    await open('Salgadas', 'Calabresa');

    expect(legends()).toEqual(['Tamanho', 'Borda', 'Adicionais']);
    const sizes = all(
      'label',
      all('fieldset', dialog()).find((f) => text(get('legend', f)) === 'Tamanho'),
    );
    expect(sizes.map((size) => text(size))).toEqual([
      'PequenaR$ 34,90',
      'MédiaR$ 49,90',
      'GrandeR$ 64,90',
      'GiganteR$ 79,90',
    ]);
    // A Pequena abre marcada (sem divisão, o primeiro tamanho) e a borda grátis também.
    expect(text(addButton())).toContain('R$ 34,90');
  });

  it('trocar o tamanho muda o preço da opção e o total', async () => {
    await openStore(undefined, menuWithoutDivision());
    await open('Salgadas', 'Calabresa');

    await click(input('Grande'));
    await click(input('Catupiry'));

    expect(text(choice('Catupiry'))).toContain('+ R$ 10,00');
    expect(text(addButton())).toContain('R$ 74,90');
  });
});

describe('barra desabilitada', () => {
  it('B10: a variação escolhida esgotou com a página aberta: "Indisponível no momento"', async () => {
    await openStore();
    await open('Bebidas', 'Coca-Cola');
    expect(text(addButton())).toContain('Adicionar');

    // A loja relê o cardápio e a lata, que estava escolhida, esgotou.
    const menu = structuredClone(DEMO_MENU);
    productIn(menu, ID.coca).variants[0]!.soldOut = true;
    fakeApi({ '/menu': () => json(menu) });
    await useStorefrontStore().reloadMenu();
    await settle();

    expect(isDisabled(addButton())).toBe(true);
    expect(text(addButton())).toBe('Indisponível no momento');
  });
});

describe('adicionar', () => {
  const coke2l = (quantity: number): MenuItemInput => ({
    kind: 'variant',
    productId: ID.coca,
    variantId: ID.coca2l,
    options: [],
    quantity,
  });

  it('L4b: o servidor confirma o preço, a página fecha e a barra conta o item', async () => {
    await openStore(() => json(quoteOf(coke2l(1))));
    await open('Bebidas', 'Coca-Cola');
    await click(input('2 L'));
    expect(text(addButton())).toContain('R$ 14,00');

    await click(addButton());

    await vi.waitFor(() => {
      expect(all('[role="dialog"]')).toHaveLength(0);
    });
    expect(text(get('footer'))).toBe('1Ver carrinhoR$ 14,00');
  });

  it('P6: a quantidade 3 mostra "Adicionar · 3" e o total, e o item vai ao carrinho com 3', async () => {
    await openStore(() => json(quoteOf(coke2l(3))));
    await open('Bebidas', 'Coca-Cola');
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
      .mock.calls.find(([url]) => url.endsWith('/menu/quote'));
    expect(JSON.parse(quote?.[1]?.body as string)).toMatchObject({ kind: 'variant', quantity: 3 });
  });

  it('o produto de grade sem divisão entra no carrinho como item "sized" de uma parte', async () => {
    const menu = structuredClone(DEMO_MENU);
    menu.grids[0]!.sizes.forEach((size) => (size.maxParts = 1));
    const sized: MenuItemInput = {
      kind: 'sized',
      sizeId: ID.pequena,
      parts: [{ position: 0, productId: ID.calabresa }],
      options: [{ itemId: ID.semBorda }],
      quantity: 1,
    };
    const result = quoteItem(menu, sized);
    if (!result.ok) throw new Error(result.error);
    await openStore(() => json(result.quote), menu);
    await open('Salgadas', 'Calabresa');

    await click(addButton());

    await vi.waitFor(() => {
      expect(all('[role="dialog"]')).toHaveLength(0);
    });
    expect(text(get('footer'))).toBe('1Ver carrinhoR$ 34,90');
    const call = vi
      .mocked<(url: string, init?: RequestInit) => Promise<Response>>(fetch)
      .mock.calls.find(([url]) => url.endsWith('/menu/quote'));
    expect(JSON.parse(call?.[1]?.body as string)).toEqual(sized);
  });

  it('P9: o botão Fechar fecha a camada sem adicionar', async () => {
    await openStore();
    await open('Bebidas', 'Coca-Cola');

    await click(all('button', dialog()).find((b) => b.getAttribute('aria-label') === 'Fechar')!);

    await vi.waitFor(() => {
      expect(all('[role="dialog"]')).toHaveLength(0);
    });
    expect(all('footer')).toHaveLength(0);
  });

  it('L4c: 422 variant_sold_out mantém a página aberta, com a mensagem em alerta', async () => {
    await openStore(() => apiError(422, 'variant_sold_out'));
    await open('Bebidas', 'Coca-Cola');

    await click(addButton());

    await vi.waitFor(() => {
      expect(text(get('[role="alert"]'))).toBe('O cardápio mudou. Revise sua escolha.');
    });
    expect(text(dialog())).toContain('Coca-Cola');
    // A camada tem o seu próprio footer: a barra do carrinho é o que fica de fora dela.
    expect(all('footer').filter((footer) => !dialog().contains(footer))).toHaveLength(0);
  });
});
