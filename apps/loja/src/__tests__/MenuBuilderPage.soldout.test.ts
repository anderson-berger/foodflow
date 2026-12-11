// O montador do cardápio novo com produto e opção esgotados (spec 004, 14.3: L7 e L8; spec 013, C5).
import type { PublicMenu } from '@foodflow/contracts';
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
import { all, get, mountPage, settle, text } from './helpers';

let app: App | undefined;

async function openBuilder(menu: PublicMenu, productId: string = ID.calabresa) {
  fakeApi({
    '/by-host/forno-alto.loja.localhost': () => json(FORNO_ALTO_STORE),
    '/by-host/forno-alto.loja.localhost/pizza/catalog': () => json(DEMO_CATALOG),
    '/by-host/forno-alto.loja.localhost/menu': () => json(menu),
  });
  app = (await mountPage(MenuBuilderPage, { path: `/montar?produto=${productId}` })).app;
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

const isDisabled = (element: HTMLElement) =>
  element.hasAttribute('disabled') ||
  element.getAttribute('aria-disabled') === 'true' ||
  element.querySelector('input')?.disabled === true;

// O UiChoice é um label com o input nativo dentro.
const radios = () => all('label').filter((label) => label.querySelector('input[type="radio"]'));

describe('esgotado no montador', () => {
  it('L7: o produto esgotado tem o botão desabilitado e o selo, e não entra nas partes', async () => {
    const menu = structuredClone(DEMO_MENU);
    menu.categories[0]!.products.find((product) => product.id === ID.margherita)!.soldOut = true;
    await openBuilder(menu);

    const button = get('[aria-label="Adicionar Margherita"]');
    expect(isDisabled(button)).toBe(true);
    expect(text(button.closest('li')!)).toContain('Esgotado hoje');
    expect(isDisabled(get('[aria-label="Adicionar Portuguesa"]'))).toBe(false);

    button.click();
    await settle();
    expect(all('.summary li').map((line) => text(line))).toEqual(['Inteira Calabresa']);
  });

  it('o produto de partida esgotado abre o montador sem partes', async () => {
    const menu = structuredClone(DEMO_MENU);
    menu.categories[0]!.products.find((product) => product.id === ID.calabresa)!.soldOut = true;
    await openBuilder(menu);

    expect(all('.summary li')).toHaveLength(0);
  });

  it('L8: a opção de borda esgotada fica desabilitada e com o selo', async () => {
    const menu = structuredClone(DEMO_MENU);
    menu.optionGroups
      .find((group) => group.id === ID.bordaGroup)!
      .items.find((item) => item.id === ID.catupiry)!.soldOut = true;
    await openBuilder(menu);

    all('[role="tab"]')
      .find((tab) => text(tab) === '2 · Opções')!
      .click();
    await settle();

    const catupiry = radios().find((radio) => text(radio).startsWith('Catupiry'))!;
    expect(isDisabled(catupiry)).toBe(true);
    expect(text(catupiry)).toContain('Esgotado');
    const cheddar = radios().find((radio) => text(radio).startsWith('Cheddar'))!;
    expect(isDisabled(cheddar)).toBe(false);
  });
});
