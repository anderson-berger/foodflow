// O passo 1 do montador do cardápio novo, montado com o Quasar. Só o fetch é falso.
import type { PublicMenu } from '@foodflow/contracts';
import { Screen } from 'quasar';
import type { App } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import MenuBuilderPage from '../modules/menu-builder/pages/MenuBuilderPage.vue';
import {
  DEMO_CATALOG,
  DEMO_MENU,
  FORNO_ALTO_STORE,
  MENU_ID as ID,
  fakeApi,
  json,
} from '@foodflow/store-core/testing';
import { all, get, mountPage, settle, text, setMobile } from './helpers';

let app: App | undefined;

async function openBuilder({
  menu = DEMO_MENU,
  path = `/montar?produto=${ID.calabresa}`,
}: { menu?: PublicMenu; path?: string } = {}) {
  fakeApi({
    '/by-host/forno-alto.loja.localhost': () => json(FORNO_ALTO_STORE),
    '/by-host/forno-alto.loja.localhost/pizza/catalog': () => json(DEMO_CATALOG),
    '/by-host/forno-alto.loja.localhost/menu': () => json(menu),
  });
  const mounted = await mountPage(MenuBuilderPage, { path });
  app = mounted.app;
  return mounted.router;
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

/** Clica e espera a tela ser redesenhada. */
async function click(element: HTMLElement) {
  element.click();
  await settle();
}

// O UiButton leva um "Enviando" escondido dentro do botão.
const buttons = (label: string) =>
  all('button').filter((b) => text(b) === label || text(b) === `${label} Enviando`);
const button = (label: string) => {
  const found = buttons(label);
  expect({ label, found: found.length }).toEqual({ label, found: 1 });
  return found[0]!;
};
const isDisabled = (element: HTMLElement) =>
  element.hasAttribute('disabled') || element.getAttribute('aria-disabled') === 'true';

const sizeButton = (name: string) =>
  all('[aria-label="Tamanho"] button').find((b) => text(b).startsWith(name))!;
const pressedSizes = () =>
  all('[aria-label="Tamanho"] button[aria-pressed="true"]').map((b) => text(b));

const tab = (label: string) => all('[role="tab"]').find((t) => text(t) === label)!;
const add = (name: string) => get(`[aria-label="Adicionar ${name}"]`);
const summaryLines = () => all('.summary li').map((line) => text(line));
const footer = () => get('footer');
const continueButton = () => get('footer button');
// A UiActionBar tem o rótulo e o preço em dois spans.
const spoken = (element: HTMLElement) =>
  all('span', element)
    .filter((part) => !part.querySelector('span') && text(part))
    .map((part) => text(part))
    .join(' ');
const checkboxes = () => all('input[type="checkbox"]');
const productNames = () => all('h3').map((heading) => text(heading));

describe('página', () => {
  it('mostra o topo, o tamanho inicial e os produtos da categoria do produto de partida', async () => {
    await openBuilder();

    expect(text(get('h1'))).toBe('Monte sua pizza');
    expect(text()).toContain('Forno Alto');
    expect(text(get('h2'))).toBe('Escolha os sabores');
    expect(pressedSizes()).toEqual(['Média 2 sabores']);
    expect(text(sizeButton('Pequena'))).toBe('Pequena 1 sabor');
    expect(productNames()).toEqual(DEMO_MENU.categories[0]!.products.map((p) => p.name));
    // O produto de partida já está na primeira parte.
    expect(summaryLines()).toEqual(['Inteira Calabresa']);
    expect(text(get('p.summary__size'))).toBe('Média · 30 cm · 6 fatias');
  });

  it('"Voltar" vai para a loja', async () => {
    const router = await openBuilder();

    get('[aria-label="Voltar"]').click();

    await vi.waitFor(() => {
      expect(router.currentRoute.value.path).toBe('/');
    });
  });

  it.each([
    ['sem produto', '/montar'],
    ['com um id que não existe', `/montar?produto=${ID.missing}`],
    ['com um produto sem grade', `/montar?produto=${ID.coca}`],
  ])('%s, volta para a loja', async (_name, path) => {
    const router = await openBuilder({ path });

    await vi.waitFor(() => {
      expect(router.currentRoute.value.path).toBe('/');
    });
  });

  it('o desenho em fatias só aparece quando o tamanho tem fatias', async () => {
    const menu = structuredClone(DEMO_MENU);
    menu.grids[0]!.sizes[1]!.slices = null;
    await openBuilder({ menu });

    expect(text(get('p.summary__size'))).toBe('Média · 30 cm');
    expect(all('.summary svg')).toHaveLength(0);

    await click(sizeButton('Grande'));
    expect(all('.summary svg')).toHaveLength(1);
  });

  it('os textos vêm do nome da parte da grade', async () => {
    const menu = structuredClone(DEMO_MENU);
    menu.grids[0]!.partLabel = 'recheio';
    menu.grids[0]!.partLabelPlural = 'recheios';
    await openBuilder({ menu });

    expect(text(get('h2'))).toBe('Escolha os recheios');
    expect(text(sizeButton('Pequena'))).toBe('Pequena 1 recheio');
    expect(tab('1 · Tamanho e recheios')).toBeDefined();
    expect(text()).toContain('o preço do recheio mais caro');
  });
});

describe('sem parte', () => {
  it('"Continuar" e a aba 2 ficam desabilitados quando o produto de partida está esgotado', async () => {
    const menu = structuredClone(DEMO_MENU);
    menu.categories[0]!.products[0]!.soldOut = true;
    await openBuilder({ menu });

    expect(isDisabled(continueButton())).toBe(true);
    expect(isDisabled(tab('2 · Opções'))).toBe(true);
    expect(text(footer())).toBe('Escolha um sabor');
  });
});

describe('troca de tamanho', () => {
  it('pergunta qual sabor tirar; cancelar mantém, confirmar troca', async () => {
    await openBuilder();
    await click(sizeButton('Grande'));
    await click(add('Margherita'));
    await click(add('Portuguesa'));

    await click(sizeButton('Média'));
    expect(text()).toContain('Média cabe 2 sabores. Qual quer tirar?');
    expect(checkboxes().map((box) => text(box.closest('label')!))).toEqual([
      '1º sabor · Calabresa',
      '2º sabor · Margherita',
      '3º sabor · Portuguesa',
    ]);

    await click(button('Cancelar'));
    await vi.waitFor(() => {
      expect(checkboxes()).toHaveLength(0);
    });
    expect(pressedSizes()).toEqual(['Grande 3 sabores']);
    expect(summaryLines()).toHaveLength(3);

    await click(sizeButton('Média'));
    expect(isDisabled(button('Confirmar'))).toBe(true);
    await click(checkboxes()[0]!);
    await click(checkboxes()[1]!);
    // Duas marcadas, e só uma precisa sair.
    expect(isDisabled(button('Confirmar'))).toBe(true);
    await click(checkboxes()[0]!);
    await click(button('Confirmar'));

    expect(pressedSizes()).toEqual(['Média 2 sabores']);
    expect(summaryLines()).toEqual(['1/2 Calabresa', '1/2 Portuguesa']);
  });

  it('para um tamanho de 1 sabor, o texto fica no singular', async () => {
    await openBuilder();
    await click(add('Margherita'));

    await click(sizeButton('Pequena'));

    expect(text()).toContain('Pequena cabe 1 sabor. Qual quer tirar?');
  });

  it('com 1 sabor por item, o ✓ troca o produto e a regra some', async () => {
    await openBuilder();
    await click(sizeButton('Pequena'));

    await click(get('[aria-label="Escolher Margherita"]'));

    expect(summaryLines()).toEqual(['Inteira Margherita']);
    expect(get('[aria-label="Escolher Margherita"]').getAttribute('aria-pressed')).toBe('true');
    expect(get('[aria-label="Escolher Calabresa"]').getAttribute('aria-pressed')).toBe('false');
    expect(text()).not.toContain('escolhidos');
  });
});

describe('categorias', () => {
  const REASON = 'Esta loja não mistura categorias no mesmo item.';
  const noMix = () => {
    const menu = structuredClone(DEMO_MENU);
    menu.grids[0]!.allowMixedCategories = false;
    return menu;
  };

  it('sem mistura, a outra aba fica desabilitada até tirar o produto', async () => {
    await openBuilder({ menu: noMix() });
    // O produto de partida é de Salgadas: a aba Doces já nasce travada.
    expect(isDisabled(tab('Doces'))).toBe(true);
    expect(text()).toContain(REASON);

    await click(get('[aria-label="Tirar Calabresa"]'));
    expect(isDisabled(tab('Doces'))).toBe(false);
    expect(text()).not.toContain(REASON);
  });

  it('com mistura, as abas são as categorias da grade, e a Doces mostra só os doces', async () => {
    await openBuilder();

    expect(all('[role="tab"][aria-selected]').map((t) => text(t))).toEqual([
      '1 · Tamanho e sabores',
      '2 · Opções',
      'Salgadas',
      'Doces',
    ]);
    await click(tab('Doces'));

    expect(productNames()).toEqual(['Chocolate com morango', 'Romeu e Julieta']);
    // Os produtos sem grade não entram no montador.
    expect(all('h3').map((h) => text(h))).not.toContain('Coca-Cola');
  });

  it('com uma categoria só, não há abas de categoria', async () => {
    const menu = structuredClone(DEMO_MENU);
    menu.categories = menu.categories.filter((category) => category.id !== ID.catDoces);
    await openBuilder({ menu });

    expect(tab('Doces')).toBeUndefined();
    expect(all('[aria-label="Categorias"]')).toHaveLength(0);
  });
});

describe('contador', () => {
  it('repete o produto e desabilita o + com o item cheio', async () => {
    await openBuilder();
    await click(sizeButton('Grande'));

    await click(add('Calabresa'));
    await click(add('Margherita'));

    expect(summaryLines()).toEqual(['2/3 Calabresa', '1/3 Margherita']);
    expect(isDisabled(add('Portuguesa'))).toBe(true);
    expect(isDisabled(add('Calabresa'))).toBe(true);
    expect(text(get('.part__count', add('Calabresa').closest('li')!))).toBe('2');
    expect(text()).toContain('3 de 3 escolhidos');
  });
});

describe('preço e passos', () => {
  it('mostra a regra e o preço do mais caro, e "Continuar" vai ao passo 2', async () => {
    await openBuilder();
    await click(add('Quatro queijos'));

    expect(text()).toContain('o preço do sabor mais caro');
    expect(text()).toContain('2 de 2 escolhidos');
    // A composição do preço só aparece no passo 2.
    expect(text(footer())).not.toContain('Pizza R$');
    expect(spoken(continueButton())).toBe('Continuar R$ 57,90');
    expect(isDisabled(tab('2 · Opções'))).toBe(false);

    await click(continueButton());

    expect(tab('2 · Opções').getAttribute('aria-selected')).toBe('true');
    expect(all('[aria-label="Tamanho"]')).toHaveLength(0);
    expect(text(footer())).toContain('Pizza R$ 57,90');

    await click(tab('1 · Tamanho e sabores'));
    expect(summaryLines()).toHaveLength(2);
  });

  it('com a regra da média, o texto e o preço mudam', async () => {
    const menu = structuredClone(DEMO_MENU);
    menu.grids[0]!.pricingRule = 'average';
    await openBuilder({ menu });
    await click(add('Quatro queijos'));

    expect(text()).toContain('você paga a média dos preços');
    expect(spoken(continueButton())).toBe('Continuar R$ 53,90');
  });

  it('sem grupo de opções, não há passo 2: o botão já é "Adicionar"', async () => {
    const menu = structuredClone(DEMO_MENU);
    menu.optionGroups = menu.optionGroups.filter((group) => group.gridId === null);
    await openBuilder({ menu });

    expect(spoken(continueButton())).toBe('Adicionar R$ 49,90');
  });
});

describe('entrada pelo cardápio', () => {
  it('um produto doce abre a aba Doces com ele no resumo', async () => {
    await openBuilder({ path: `/montar?produto=${ID.romeu}` });

    expect(tab('Doces').getAttribute('aria-selected')).toBe('true');
    expect(summaryLines()).toEqual(['Inteira Romeu e Julieta']);
  });
});
