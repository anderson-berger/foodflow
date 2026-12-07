// O passo 1 do montador, montado com o Quasar. Só o fetch é falso.
import type { PublicPizzaCatalog } from '@foodflow/contracts';
import { Screen } from 'quasar';
import type { App } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import BuilderPage from '../modules/pizza-builder/pages/BuilderPage.vue';
import { DEMO_CATALOG, FLAVOR, FORNO_ALTO_STORE, SIZE } from '@foodflow/store-core/testing';
import { all, fakeApi, get, json, mountPage, settle, text, setMobile } from './helpers';

let app: App | undefined;

async function openBuilder({
  catalog = DEMO_CATALOG,
  path = '/montar',
}: { catalog?: PublicPizzaCatalog; path?: string } = {}) {
  fakeApi({
    '/by-host/forno-alto.loja.localhost': () => json(FORNO_ALTO_STORE),
    '/by-host/forno-alto.loja.localhost/pizza/catalog': () => json(catalog),
  });
  const mounted = await mountPage(BuilderPage, { path });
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
const flavorNames = () => all('h3').map((heading) => text(heading));

describe('página', () => {
  it('mostra o topo, o tamanho inicial e os sabores salgados', async () => {
    await openBuilder();

    expect(text(get('h1'))).toBe('Monte sua pizza');
    expect(text()).toContain('Forno Alto');
    expect(pressedSizes()).toEqual(['Média 2 sabores']);
    expect(text(sizeButton('Pequena'))).toBe('Pequena 1 sabor');
    expect(flavorNames()).toEqual(
      DEMO_CATALOG.flavors.filter((f) => f.category === 'savory').map((f) => f.name),
    );
    expect(text()).toContain('ESPECIAL');
  });

  it('"Voltar" vai para a loja', async () => {
    const router = await openBuilder();

    get('[aria-label="Voltar"]').click();

    await vi.waitFor(() => {
      expect(router.currentRoute.value.path).toBe('/');
    });
  });

  it('catálogo sem tamanho volta para a loja', async () => {
    const router = await openBuilder({ catalog: { ...DEMO_CATALOG, sizes: [] } });

    await vi.waitFor(() => {
      expect(router.currentRoute.value.path).toBe('/');
    });
  });
});

describe('sem sabor', () => {
  it('"Continuar" e a aba 2 ficam desabilitados, sem breakdown', async () => {
    await openBuilder();

    expect(isDisabled(continueButton())).toBe(true);
    expect(isDisabled(tab('2 · Borda e adicionais'))).toBe(true);
    expect(text(footer())).toBe('Escolha um sabor');
  });
});

describe('troca de tamanho', () => {
  it('pergunta qual sabor tirar; cancelar mantém, confirmar troca', async () => {
    await openBuilder();
    await click(sizeButton('Grande'));
    await click(add('Calabresa'));
    await click(add('Margherita'));
    await click(add('Portuguesa'));

    await click(sizeButton('Média'));
    expect(text()).toContain('A Média cabe 2 sabores. Qual quer tirar?');
    expect(checkboxes().map((box) => text(box.closest('label')!))).toEqual([
      '1ª · Calabresa',
      '2ª · Margherita',
      '3ª · Portuguesa',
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
    await click(add('Calabresa'));
    await click(add('Margherita'));

    await click(sizeButton('Pequena'));

    expect(text()).toContain('A Pequena cabe 1 sabor. Qual quer tirar?');
  });

  it('com 1 sabor por pizza, o ✓ troca o sabor e a regra some', async () => {
    await openBuilder();
    await click(sizeButton('Pequena'));

    await click(get('[aria-label="Escolher Calabresa"]'));
    await click(get('[aria-label="Escolher Margherita"]'));

    expect(summaryLines()).toEqual(['Inteira Margherita']);
    expect(get('[aria-label="Escolher Margherita"]').getAttribute('aria-pressed')).toBe('true');
    expect(get('[aria-label="Escolher Calabresa"]').getAttribute('aria-pressed')).toBe('false');
    expect(text()).not.toContain('escolhidos');
  });
});

describe('categorias', () => {
  const REASON = 'Esta pizzaria não mistura salgadas e doces na mesma pizza.';
  const noMix: PublicPizzaCatalog = {
    ...DEMO_CATALOG,
    settings: { ...DEMO_CATALOG.settings, allowMixedCategories: false },
  };

  it('sem mistura, a outra aba fica desabilitada até tirar o sabor', async () => {
    await openBuilder({ catalog: noMix });
    expect(isDisabled(tab('Doces'))).toBe(false);

    await click(add('Calabresa'));
    expect(isDisabled(tab('Doces'))).toBe(true);
    expect(text()).toContain(REASON);

    await click(get('[aria-label="Tirar Calabresa"]'));
    expect(isDisabled(tab('Doces'))).toBe(false);
    expect(text()).not.toContain(REASON);
  });

  it('a aba Doces mostra só os doces, e some sem sabor doce', async () => {
    await openBuilder();
    await click(tab('Doces'));

    expect(flavorNames()).toEqual(['Chocolate com morango', 'Romeu e Julieta']);

    app!.unmount();
    document.body.innerHTML = '';
    const flavors = DEMO_CATALOG.flavors.filter((f) => f.category === 'savory');
    await openBuilder({ catalog: { ...DEMO_CATALOG, flavors } });

    expect(tab('Doces')).toBeUndefined();
  });
});

describe('contador', () => {
  it('repete o sabor e desabilita o + com a pizza cheia', async () => {
    await openBuilder();
    await click(sizeButton('Grande'));

    await click(add('Calabresa'));
    await click(add('Calabresa'));
    await click(add('Margherita'));

    expect(summaryLines()).toEqual(['2/3 Calabresa', '1/3 Margherita']);
    expect(isDisabled(add('Portuguesa'))).toBe(true);
    expect(isDisabled(add('Calabresa'))).toBe(true);
    expect(text(get('.flavor__count', add('Calabresa').closest('li')!))).toBe('2');
    expect(text()).toContain('3 de 3 escolhidos');
  });
});

describe('preço e passos', () => {
  it('mostra a regra e o preço do sabor mais caro, e "Continuar" vai ao passo 2', async () => {
    await openBuilder();
    await click(add('Calabresa'));
    await click(add('Quatro queijos'));

    expect(text()).toContain('o preço do sabor mais caro');
    expect(text()).toContain('2 de 2 escolhidos');
    // A composição do preço só aparece no passo 2.
    expect(text(footer())).not.toContain('Pizza R$');
    expect(spoken(continueButton())).toBe('Continuar R$ 57,90');
    expect(isDisabled(tab('2 · Borda e adicionais'))).toBe(false);

    await click(continueButton());

    expect(tab('2 · Borda e adicionais').getAttribute('aria-selected')).toBe('true');
    expect(all('[aria-label="Tamanho"]')).toHaveLength(0);

    await click(tab('1 · Tamanho e sabores'));
    expect(summaryLines()).toHaveLength(2);
  });

  it('com a regra da média, o texto e o preço mudam', async () => {
    await openBuilder({
      catalog: {
        ...DEMO_CATALOG,
        settings: { ...DEMO_CATALOG.settings, pricingRule: 'average' },
      },
    });
    await click(add('Calabresa'));
    await click(add('Quatro queijos'));

    expect(text()).toContain('você paga a média dos preços');
    expect(spoken(continueButton())).toBe('Continuar R$ 53,90');
  });
});

describe('entrada pelo cardápio', () => {
  it('um sabor doce abre a aba Doces com ele no resumo', async () => {
    await openBuilder({ path: `/montar?sabor=${FLAVOR.romeuEJulieta}` });

    expect(tab('Doces').getAttribute('aria-selected')).toBe('true');
    expect(summaryLines()).toEqual(['Inteira Romeu e Julieta']);
  });

  it('um id fora do cardápio é ignorado', async () => {
    await openBuilder({ path: `/montar?sabor=${SIZE.media}` });

    expect(summaryLines()).toHaveLength(0);
    expect(tab('Salgadas').getAttribute('aria-selected')).toBe('true');
  });
});
