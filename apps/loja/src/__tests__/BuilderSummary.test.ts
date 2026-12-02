// O resumo do montador, com o desenho. As ações vêm direto do composable.
import type { App } from 'vue';
import { defineComponent, h, nextTick, shallowRef } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import BuilderSummary from '../modules/pizza-builder/components/BuilderSummary.vue';
import { usePizzaBuilder, type PizzaBuilder } from '../modules/pizza-builder/usePizzaBuilder';
import { DEMO_CATALOG, FLAVOR, ITEM } from '@foodflow/store-core/testing';
import { all, get, mountPage, text } from './helpers';

let app: App | undefined;

async function mountSummary(catalog = structuredClone(DEMO_CATALOG)) {
  let builder!: PizzaBuilder;
  const Host = defineComponent(() => {
    builder = usePizzaBuilder(shallowRef(catalog));
    return () => h(BuilderSummary, { catalog, builder });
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

describe('BuilderSummary', () => {
  it('sem sabor, mostra o disco vazio e o tamanho', async () => {
    await mountSummary();

    expect(text()).toBe('Média · 30 cm · 6 fatias');
    expect(all('path')).toHaveLength(0);
    expect(label()).toBe('Pizza sem sabores');
  });

  it('desenha as fatias e lista os sabores e as opções pagas', async () => {
    const builder = await mountSummary();
    builder.addFlavor(FLAVOR.calabresa);
    builder.addFlavor(FLAVOR.quatroQueijos);
    builder.toggleOption(ITEM.catupiry);
    builder.toggleOption(ITEM.bacon);
    await nextTick();

    expect(fills()).toEqual(['#b45309', '#ca8a04']);
    expect(lines()).toEqual(['1/2 Calabresa', '1/2 Quatro queijos']);
    expect(text()).toContain('+ Catupiry · Bacon');
    expect(label()).toBe('1/2 Calabresa · 1/2 Quatro queijos');
  });

  it('a borda grátis não aparece, e um sabor repetido é a pizza inteira', async () => {
    const builder = await mountSummary();
    builder.addFlavor(FLAVOR.calabresa);
    builder.addFlavor(FLAVOR.calabresa);
    await nextTick();

    expect(fills()).toHaveLength(2);
    expect(lines()).toEqual(['Inteira Calabresa']);
    expect(text()).not.toContain('+');
    expect(label()).toBe('Calabresa (inteira)');
  });

  it('sem diâmetro e sem cor no cadastro', async () => {
    const catalog = structuredClone(DEMO_CATALOG);
    catalog.sizes[1]!.diameterCm = null;
    catalog.flavors[0]!.color = null;
    const builder = await mountSummary(catalog);
    builder.addFlavor(FLAVOR.calabresa);
    await nextTick();

    expect(text()).toContain('Média · 6 fatias');
    expect(fills()).toEqual(['var(--ff-flavor-fallback-1)']);
  });
});
