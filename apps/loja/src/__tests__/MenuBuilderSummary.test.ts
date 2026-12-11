// O resumo do montador do cardápio novo: o tamanho e as partes, com a foto (decisão 182). As ações vêm direto do composable.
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
const photos = () => all('li img').map((img) => img.getAttribute('src'));
const initials = () => all('li .thumb--initial').map((span) => span.getAttribute('data-initial'));

describe('MenuBuilderSummary', () => {
  it('sem parte, mostra só o tamanho', async () => {
    await mountSummary();

    expect(text()).toBe('Média · 30 cm · 6 fatias');
    expect(all('li')).toHaveLength(0);
    expect(all('svg')).toHaveLength(0);
  });

  it('lista as partes com a foto, e as opções pagas', async () => {
    const menu = structuredClone(DEMO_MENU);
    menu.categories[0]!.products[0]!.photoUrl = 'https://cdn.test/calabresa.webp';
    const builder = await mountSummary(menu);
    builder.addPart(ID.calabresa);
    builder.addPart(ID.quatroQueijos);
    builder.toggleOption(ID.catupiry);
    builder.toggleOption(ID.bacon);
    await nextTick();

    expect(lines()).toEqual(['1/2 Calabresa', '1/2 Quatro queijos']);
    expect(photos()).toEqual(['https://cdn.test/calabresa.webp']);
    expect(initials()).toEqual(['Q']);
    expect(text()).toContain('+ Catupiry · Bacon');
  });

  it('a borda grátis não aparece, e um produto repetido é o item inteiro', async () => {
    const builder = await mountSummary();
    builder.addPart(ID.calabresa);
    builder.addPart(ID.calabresa);
    await nextTick();

    expect(lines()).toEqual(['Inteira Calabresa']);
    expect(text()).not.toContain('+');
  });

  it('sem diâmetro nem fatias no tamanho, a lista continua', async () => {
    const menu = structuredClone(DEMO_MENU);
    menu.grids[0]!.sizes[1]!.diameterCm = null;
    menu.grids[0]!.sizes[1]!.slices = null;
    const builder = await mountSummary(menu);
    builder.addPart(ID.calabresa);
    await nextTick();

    expect(text(get('p.summary__size'))).toBe('Média');
    expect(lines()).toEqual(['Inteira Calabresa']);
  });
});
