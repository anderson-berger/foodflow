// O resumo do montador do cardápio novo, com o desenho. As ações vêm direto do composable.
import type { PublicMenu } from '@foodflow/contracts';
import type { App } from 'vue';
import { defineComponent, h, nextTick, shallowRef } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import MenuBuilderSummary from '../modules/menu-builder/components/MenuBuilderSummary.vue';
import { useSizedBuilder, type SizedBuilder } from '@foodflow/store-core';
import { DEMO_MENU, MENU_ID as ID } from '@foodflow/store-core/testing';
import { all, get, mountPage, text } from './helpers';

let app: App | undefined;

/** O montador sem parte: o produto de partida só dá a grade, e sai da primeira posição. */
async function mountSummary(menu: PublicMenu = structuredClone(DEMO_MENU)) {
  let builder!: SizedBuilder;
  const Host = defineComponent(() => {
    builder = useSizedBuilder(shallowRef(menu), ID.calabresa);
    builder.removePart(0);
    return () => h(MenuBuilderSummary, { menu, builder });
  });
  ({ app } = await mountPage(Host));
  return builder;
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
});

const lines = () => all('li').map((line) => text(line));
const fills = () => all('path').map((path) => path.style.fill);
const label = () => get('svg').getAttribute('aria-label');

describe('MenuBuilderSummary', () => {
  it('sem parte, mostra o disco vazio e o tamanho', async () => {
    await mountSummary();

    expect(text()).toBe('Média · 30 cm · 6 fatias');
    expect(all('path')).toHaveLength(0);
    expect(label()).toBe('Pizza sem sabores');
  });

  it('desenha as fatias e lista as partes e as opções pagas', async () => {
    const menu = structuredClone(DEMO_MENU);
    menu.categories[0]!.products[0]!.color = '#b45309';
    menu.categories[0]!.products[4]!.color = '#ca8a04';
    const builder = await mountSummary(menu);
    builder.addPart(ID.calabresa);
    builder.addPart(ID.quatroQueijos);
    builder.toggleOption(ID.catupiry);
    builder.toggleOption(ID.bacon);
    await nextTick();

    expect(fills()).toEqual(['#b45309', '#ca8a04']);
    expect(lines()).toEqual(['1/2 Calabresa', '1/2 Quatro queijos']);
    expect(text()).toContain('+ Catupiry · Bacon');
    expect(label()).toBe('1/2 Calabresa · 1/2 Quatro queijos');
  });

  it('a borda grátis não aparece, e um produto repetido é o item inteiro', async () => {
    const builder = await mountSummary();
    builder.addPart(ID.calabresa);
    builder.addPart(ID.calabresa);
    await nextTick();

    expect(fills()).toHaveLength(2);
    expect(lines()).toEqual(['Inteira Calabresa']);
    expect(text()).not.toContain('+');
    expect(label()).toBe('Calabresa (inteira)');
  });

  it('sem diâmetro e sem cor no cadastro', async () => {
    const menu = structuredClone(DEMO_MENU);
    menu.grids[0]!.sizes[1]!.diameterCm = null;
    const builder = await mountSummary(menu);
    builder.addPart(ID.calabresa);
    await nextTick();

    expect(text()).toContain('Média · 6 fatias');
    expect(fills()).toEqual(['var(--ff-flavor-fallback-1)']);
  });

  it('sem fatias no tamanho, não há desenho; a lista continua', async () => {
    const menu = structuredClone(DEMO_MENU);
    menu.grids[0]!.sizes[1]!.slices = null;
    const builder = await mountSummary(menu);
    builder.addPart(ID.calabresa);
    await nextTick();

    expect(all('svg')).toHaveLength(0);
    expect(text()).toContain('Média · 30 cm');
    expect(lines()).toEqual(['Inteira Calabresa']);
  });
});
