// O montador com sabor e opção esgotados (spec 004, 14.3: L7 e L8). Só o fetch é falso.
import type { PublicPizzaCatalog } from '@foodflow/contracts';
import type { App } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import BuilderPage from '../modules/pizza-builder/pages/BuilderPage.vue';
import {
  DEMO_CATALOG,
  FLAVOR,
  FORNO_ALTO_STORE,
  ITEM,
  fakeApi,
  json,
} from '@foodflow/store-core/testing';
import { all, get, mountPage, settle, text } from './helpers';

let app: App | undefined;

async function openBuilder(catalog: PublicPizzaCatalog) {
  fakeApi({
    '/by-host/forno-alto.loja.localhost': () => json(FORNO_ALTO_STORE),
    '/by-host/forno-alto.loja.localhost/pizza/catalog': () => json(catalog),
  });
  app = (await mountPage(BuilderPage, { path: '/montar' })).app;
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
  it('L7: o sabor esgotado tem o botão desabilitado e o selo', async () => {
    const catalog = structuredClone(DEMO_CATALOG);
    catalog.flavors.find((flavor) => flavor.id === FLAVOR.calabresa)!.soldOut = true;
    await openBuilder(catalog);

    const button = get('[aria-label="Adicionar Calabresa"]');
    expect(isDisabled(button)).toBe(true);
    expect(text(button.closest('li')!)).toContain('Esgotado hoje');
    expect(isDisabled(get('[aria-label="Adicionar Margherita"]'))).toBe(false);

    button.click();
    await settle();
    expect(all('.summary li')).toHaveLength(0);
  });

  it('L8: a opção de borda esgotada fica desabilitada e com o selo', async () => {
    const catalog = structuredClone(DEMO_CATALOG);
    catalog.optionGroups
      .find((group) => group.items.some((item) => item.id === ITEM.catupiry))!
      .items.find((item) => item.id === ITEM.catupiry)!.soldOut = true;
    await openBuilder(catalog);

    get('[aria-label="Adicionar Calabresa"]').click();
    await settle();
    all('[role="tab"]')
      .find((tab) => text(tab) === '2 · Borda e adicionais')!
      .click();
    await settle();

    const catupiry = radios().find((radio) => text(radio).startsWith('Catupiry'))!;
    expect(isDisabled(catupiry)).toBe(true);
    expect(text(catupiry)).toContain('Esgotado');
    const cheddar = radios().find((radio) => text(radio).startsWith('Cheddar'))!;
    expect(isDisabled(cheddar)).toBe(false);
  });
});
