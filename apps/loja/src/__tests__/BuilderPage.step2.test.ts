// O passo 2 do montador e o "Adicionar", com o app inteiro: a volta para a loja mostra a
// barra do carrinho. Só o fetch é falso.
import type { PublicPizzaCatalog } from '@foodflow/contracts';
import { quotePizza } from '@foodflow/pizza-pricing';
import { Screen } from 'quasar';
import type { App as VueApp } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App.vue';
import { DEMO_CATALOG, FORNO_ALTO_STORE, ITEM } from '@foodflow/store-core/testing';
import { all, apiError, fakeApi, get, json, mountPage, settle, text, setMobile } from './helpers';

let app: VueApp | undefined;

async function openBuilder({
  catalog = DEMO_CATALOG,
  quote = () => apiError(500, 'internal_error'),
}: { catalog?: PublicPizzaCatalog; quote?: () => Response } = {}) {
  const fetch = fakeApi({
    '/by-host/forno-alto.loja.localhost': () => json(FORNO_ALTO_STORE),
    '/pizza/catalog': () => json(catalog),
    '/pizza/quote': quote,
  });
  const mounted = await mountPage(App, { path: '/montar' });
  app = mounted.app;
  // A rota carrega a página sob demanda.
  await vi.waitFor(() => {
    expect(all('[aria-label="Tamanho"]')).toHaveLength(1);
  });
  return { fetch, router: mounted.router };
}

// Um componente não registrado só gera aviso: sem isto, o teste passaria sem montá-lo.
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

async function click(element: HTMLElement) {
  element.click();
  await settle();
}

const add = (name: string) => click(get(`[aria-label="Adicionar ${name}"]`));
const size = (name: string) =>
  click(all('[aria-label="Tamanho"] button').find((b) => text(b).startsWith(name))!);
const tab = (label: string) => all('[role="tab"]').find((t) => text(t) === label)!;
const step1 = () => click(tab('1 · Tamanho e sabores'));
const footerButton = () => get('footer button');
// O UiChoice e a UiActionBar guardam o nome e o valor em spans separados.
const spoken = (element: HTMLElement) =>
  all('span', element)
    .filter((part) => !part.querySelector('span') && text(part))
    .map((part) => text(part))
    .join(' ');
const next = () => click(footerButton());
// O UiChoice é um label com o input nativo; a fração é um UiChip com aria-pressed.
const controls = (role: 'radio' | 'checkbox', root?: ParentNode) =>
  all('label', root).filter((label) => label.querySelector(`input[type="${role}"]`));
const fractionChips = (root: ParentNode) => all('button[aria-pressed]', root);
const option = (role: 'radio' | 'checkbox', name: string, root?: ParentNode) =>
  (root ? fractionChips(root) : controls(role)).find((control) => text(control).startsWith(name))!;
const isChecked = (element: HTMLElement) =>
  element.tagName === 'BUTTON'
    ? element.getAttribute('aria-pressed') === 'true'
    : element.querySelector('input')!.checked;
const fractionsOf = (name: string) => get(`[aria-label="Onde vai ${name}"]`);

async function halfAndHalf() {
  await add('Calabresa');
  await add('Quatro queijos');
  await next();
}

describe('passo 2', () => {
  it('mostra os grupos, as dicas e os preços no tamanho', async () => {
    await openBuilder();
    await halfAndHalf();

    expect(all('legend').map((heading) => text(heading))).toEqual(['Borda', 'Adicionais']);
    expect(text()).toContain('Escolha 1');
    expect(text()).toContain('Opcional, até 3');
    expect(controls('radio').map((radio) => spoken(radio))).toEqual([
      'Sem borda recheada',
      'Catupiry + R$ 8,00',
      'Cheddar + R$ 8,00',
    ]);
    expect(spoken(footerButton())).toBe('Adicionar R$ 57,90');
  });

  it('a borda grátis vem marcada, e outra borda toma o lugar dela', async () => {
    await openBuilder();
    await halfAndHalf();
    expect(isChecked(option('radio', 'Sem borda'))).toBe(true);

    await click(option('radio', 'Catupiry'));

    expect(isChecked(option('radio', 'Catupiry'))).toBe(true);
    expect(isChecked(option('radio', 'Sem borda'))).toBe(false);
    expect(text(get('footer'))).toContain('Borda R$ 8,00');
  });

  it('Catupiry e Bacon na Média dão R$ 71,90', async () => {
    await openBuilder();
    await halfAndHalf();

    await click(option('radio', 'Catupiry'));
    await click(option('checkbox', 'Bacon'));

    expect(spoken(footerButton())).toBe('Adicionar R$ 71,90');
  });

  it('adicional só numa fração, com preço proporcional', async () => {
    await openBuilder({
      catalog: {
        ...DEMO_CATALOG,
        settings: { ...DEMO_CATALOG.settings, fractionOptionPricing: 'proportional' },
      },
    });
    await size('Grande');
    await add('Calabresa');
    await add('Margherita');
    await add('Portuguesa');
    await next();
    await click(option('checkbox', 'Bacon'));
    const chooser = () => fractionsOf('Bacon');
    expect(isChecked(option('checkbox', 'Pizza inteira', chooser()))).toBe(true);

    await click(option('checkbox', '1ª · Calabresa', chooser()));

    expect(text(get('footer'))).toContain('Adicionais R$ 2,67');
    expect(isChecked(option('checkbox', 'Pizza inteira', chooser()))).toBe(false);

    // Desmarcar todas volta para a pizza inteira.
    await click(option('checkbox', '1ª · Calabresa', chooser()));
    expect(isChecked(option('checkbox', 'Pizza inteira', chooser()))).toBe(true);
    expect(text(get('footer'))).toContain('Adicionais R$ 8,00');
  });

  it('sem allowPerFraction, ou com 1 sabor, não há escolha de frações', async () => {
    await openBuilder();
    await halfAndHalf();
    await click(option('radio', 'Catupiry'));
    expect(all('[aria-label^="Onde vai"]')).toHaveLength(0);

    await step1();
    await click(get('[aria-label="Tirar Calabresa"]'));
    await next();
    await click(option('checkbox', 'Bacon'));

    expect(all('[aria-label^="Onde vai"]')).toHaveLength(0);
  });

  it('voltar ao passo 1 mantém tudo; mudar os sabores desfaz só as frações', async () => {
    await openBuilder();
    await halfAndHalf();
    await click(option('checkbox', 'Bacon'));
    await click(option('checkbox', '2ª · Quatro queijos', fractionsOf('Bacon')));

    await step1();
    await next();
    expect(isChecked(option('checkbox', '2ª · Quatro queijos', fractionsOf('Bacon')))).toBe(true);

    await step1();
    await click(get('[aria-label="Tirar Quatro queijos"]'));
    await add('Margherita');
    await next();

    expect(isChecked(option('checkbox', 'Bacon'))).toBe(false);
  });

  it('no máximo do grupo, as outras opções ficam desabilitadas', async () => {
    const catalog = structuredClone(DEMO_CATALOG);
    catalog.optionGroups[1]!.maxSelect = 2;
    catalog.optionGroups[1]!.items.push({
      id: '00000000-0000-7000-8000-000000000046',
      name: 'Milho',
      prices: catalog.optionGroups[1]!.items[0]!.prices,
      soldOut: false,
    });
    await openBuilder({ catalog });
    await halfAndHalf();

    await click(option('checkbox', 'Bacon'));
    await click(option('checkbox', 'Azeitona'));

    expect(option('checkbox', 'Milho').querySelector('input')!.disabled).toBe(true);
  });

  it('grupo opcional de escolha única pode voltar para nenhuma', async () => {
    const catalog = structuredClone(DEMO_CATALOG);
    catalog.optionGroups[0]!.minSelect = 0;
    await openBuilder({ catalog });
    await halfAndHalf();
    await click(option('radio', 'Catupiry'));

    await click(option('radio', 'Nenhuma opção'));

    expect(isChecked(option('radio', 'Catupiry'))).toBe(false);
    expect(spoken(footerButton())).toBe('Adicionar R$ 57,90');
  });

  it('grupo obrigatório sem opção grátis: Adicionar espera a escolha', async () => {
    const catalog = structuredClone(DEMO_CATALOG);
    catalog.optionGroups[0]!.items = catalog.optionGroups[0]!.items.filter(
      (item) => item.id !== ITEM.semBorda,
    );
    await openBuilder({ catalog });
    await halfAndHalf();
    expect(footerButton().hasAttribute('disabled')).toBe(true);

    await click(option('radio', 'Catupiry'));

    expect(spoken(footerButton())).toBe('Adicionar R$ 65,90');
  });
});

describe('Adicionar', () => {
  // De volta à loja, a barra do carrinho só existe no celular.
  const wide = Screen.lt.md;
  beforeEach(() => {
    setMobile(true);
  });
  afterEach(() => {
    Screen.lt.md = wide;
  });

  it('com o servidor de acordo, volta para a loja com o item na barra', async () => {
    const result = quotePizza(DEMO_CATALOG, {
      sizeId: DEMO_CATALOG.sizes[1]!.id,
      fractions: [0, 4].map((flavor, position) => ({
        position,
        flavorId: DEMO_CATALOG.flavors[flavor]!.id,
      })),
      options: [{ itemId: ITEM.semBorda }],
      quantity: 1,
    });
    if (!result.ok) throw new Error(result.error);
    const { router } = await openBuilder({ quote: () => json(result.quote) });
    await halfAndHalf();

    await next();

    await vi.waitFor(() => {
      expect(router.currentRoute.value.path).toBe('/');
      expect(
        ['.ui-cart__count', '.ui-cart__left > span:last-child', '.ui-cart__total'].map((part) =>
          text(get(part, get('footer'))),
        ),
      ).toEqual(['1', 'Ver carrinho', 'R$ 57,90']);
    });
  });

  it('na falha, fica no montador com o aviso, que some na próxima escolha', async () => {
    const { router } = await openBuilder();
    await halfAndHalf();

    await next();

    expect(router.currentRoute.value.path).toBe('/montar');
    expect(text(get('footer [role="alert"]'))).toBe('Não foi possível adicionar. Tente de novo.');

    await click(option('checkbox', 'Bacon'));

    expect(all('[role="alert"]')).toHaveLength(0);
  });
});
