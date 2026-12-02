// As regras do montador, sem tela (tarefa 001/T08).
import type { PublicPizzaCatalog } from '@foodflow/contracts';
import { describe, expect, it } from 'vitest';
import { shallowRef } from 'vue';
import { usePizzaBuilder } from '../modules/pizza-builder/usePizzaBuilder';
import { DEMO_CATALOG, FLAVOR, GROUP, ITEM, SIZE } from '@foodflow/store-core/testing';

function build(change?: (catalog: PublicPizzaCatalog) => void, initialFlavorId?: string) {
  const data = structuredClone(DEMO_CATALOG);
  change?.(data);
  const catalog = shallowRef(data);
  return { catalog, builder: usePizzaBuilder(catalog, initialFlavorId) };
}

type Builder = ReturnType<typeof build>['builder'];

const add = (builder: Builder, ...ids: string[]) => ids.forEach((id) => builder.addFlavor(id));

const quoteOf = (builder: Builder) => {
  const result = builder.result.value;
  if (!result.ok) throw new Error(`quote failed: ${result.error}`);
  return result.quote;
};

const chosen = (builder: Builder) => Object.fromEntries(builder.options.value);

function largeWithThree() {
  const { catalog, builder } = build();
  builder.requestSize(SIZE.grande);
  add(builder, FLAVOR.calabresa, FLAVOR.margherita, FLAVOR.portuguesa);
  return { catalog, builder };
}

describe('inicialização', () => {
  it('começa na Média, sem sabor e com a borda grátis', () => {
    const { builder } = build();

    expect(builder.sizeId.value).toBe(SIZE.media);
    expect(builder.fractions.value).toEqual([]);
    expect(chosen(builder)).toEqual({ [ITEM.semBorda]: null });
    expect(builder.result.value).toEqual({ ok: false, error: 'no_flavors' });
    expect(builder.breakdown.value).toBeNull();
  });

  it('o sabor do cardápio ocupa a primeira fração', () => {
    const { builder } = build(undefined, FLAVOR.calabresa);

    expect(builder.fractions.value).toEqual([FLAVOR.calabresa]);
  });

  it('um sabor que não existe é ignorado', () => {
    const { builder } = build(undefined, 'nao-existe');

    expect(builder.fractions.value).toEqual([]);
  });

  it('sem tamanho divisível, começa no primeiro', () => {
    const { builder } = build((c) => {
      c.sizes.forEach((s) => (s.maxFlavors = 1));
    });

    expect(builder.sizeId.value).toBe(SIZE.pequena);
  });
});

describe('contador de sabores', () => {
  it('repete o sabor e não passa do limite', () => {
    const { builder } = build();
    builder.requestSize(SIZE.grande);

    add(builder, FLAVOR.calabresa, FLAVOR.calabresa, FLAVOR.margherita);

    expect(quoteOf(builder).summary).toBe('2/3 Calabresa · 1/3 Margherita');
    expect(builder.isFull.value).toBe(true);
    expect(builder.countOf(FLAVOR.calabresa)).toBe(2);

    builder.addFlavor(FLAVOR.portuguesa);

    expect(builder.fractions.value).toEqual([
      FLAVOR.calabresa,
      FLAVOR.calabresa,
      FLAVOR.margherita,
    ]);
  });

  it('tira a fração de maior posição, e as seguintes sobem', () => {
    const { builder } = build();
    builder.requestSize(SIZE.grande);
    add(builder, FLAVOR.calabresa, FLAVOR.calabresa, FLAVOR.margherita);

    builder.removeFlavor(FLAVOR.calabresa);

    expect(builder.input.value.fractions).toEqual([
      { position: 0, flavorId: FLAVOR.calabresa },
      { position: 1, flavorId: FLAVOR.margherita },
    ]);
  });

  it('na Pequena, escolher outro sabor troca o atual', () => {
    const { builder } = build();
    builder.requestSize(SIZE.pequena);

    add(builder, FLAVOR.calabresa, FLAVOR.margherita);

    expect(builder.fractions.value).toEqual([FLAVOR.margherita]);
  });
});

describe('troca de tamanho', () => {
  it('para um tamanho onde não cabe, pede quantas tirar e não troca', () => {
    const { builder } = largeWithThree();

    expect(builder.requestSize(SIZE.media)).toEqual({ ok: false, mustRemove: 1 });
    expect(builder.sizeId.value).toBe(SIZE.grande);
    expect(builder.fractions.value).toHaveLength(3);
  });

  it('applySize tira as posições escolhidas e renumera', () => {
    const { builder } = largeWithThree();

    builder.applySize(SIZE.media, [0]);

    expect(builder.sizeId.value).toBe(SIZE.media);
    expect(builder.input.value.fractions).toEqual([
      { position: 0, flavorId: FLAVOR.margherita },
      { position: 1, flavorId: FLAVOR.portuguesa },
    ]);
  });

  it.each<[string, number[]]>([
    ['de menos', []],
    ['demais', [0, 1]],
    ['inexistente', [5]],
  ])('applySize com posição %s é erro de programação', (_name, positions) => {
    const { builder } = largeWithThree();

    expect(() => builder.applySize(SIZE.media, positions)).toThrow();
    expect(builder.sizeId.value).toBe(SIZE.grande);
  });

  it('quando cabe, troca direto e mantém as escolhas por fração', () => {
    const { builder } = build();
    add(builder, FLAVOR.calabresa, FLAVOR.margherita);
    builder.toggleOption(ITEM.bacon);
    builder.setOptionFractions(ITEM.bacon, [1]);

    expect(builder.requestSize(SIZE.grande)).toEqual({ ok: true });
    expect(chosen(builder)).toMatchObject({ [ITEM.bacon]: [1] });
  });
});

describe('categorias', () => {
  const noMix = (c: PublicPizzaCatalog) => {
    c.settings.allowMixedCategories = false;
  };

  it('com a mistura proibida, trava a categoria oposta à do primeiro sabor', () => {
    const { builder } = build(noMix);
    expect(builder.lockedCategory.value).toBeNull();

    builder.addFlavor(FLAVOR.calabresa);
    expect(builder.lockedCategory.value).toBe('sweet');

    builder.removeFlavor(FLAVOR.calabresa);
    builder.addFlavor(FLAVOR.romeuEJulieta);
    expect(builder.lockedCategory.value).toBe('savory');
  });

  it('com a mistura permitida, não trava nada', () => {
    const { builder } = build(undefined, FLAVOR.calabresa);

    expect(builder.lockedCategory.value).toBeNull();
  });
});

describe('opções', () => {
  it('num grupo de escolha única, uma desliga a outra', () => {
    const { builder } = build();

    builder.toggleOption(ITEM.catupiry);

    expect(chosen(builder)).toEqual({ [ITEM.catupiry]: null });
  });

  it('um grupo obrigatório não fica vazio', () => {
    const { builder } = build();

    builder.toggleOption(ITEM.semBorda);

    expect(chosen(builder)).toEqual({ [ITEM.semBorda]: null });
  });

  it('liga e desliga um adicional, sem passar do máximo do grupo', () => {
    const { builder } = build((c) => {
      c.optionGroups[1]!.maxSelect = 1 + 1;
      c.optionGroups[1]!.items.push({ id: 'extra', name: 'Extra', prices: [] });
    });

    builder.toggleOption(ITEM.bacon);
    builder.toggleOption(ITEM.azeitona);
    builder.toggleOption('extra');
    expect(Object.keys(chosen(builder))).toEqual([ITEM.semBorda, ITEM.bacon, ITEM.azeitona]);

    builder.toggleOption(ITEM.bacon);
    expect(Object.keys(chosen(builder))).toEqual([ITEM.semBorda, ITEM.azeitona]);
  });

  it('ordena as frações, e a lista vazia volta para a pizza inteira', () => {
    const { builder } = build();
    builder.toggleOption(ITEM.bacon);

    builder.setOptionFractions(ITEM.bacon, [1, 0, 1]);
    expect(chosen(builder)).toMatchObject({ [ITEM.bacon]: [0, 1] });

    builder.setOptionFractions(ITEM.bacon, []);
    expect(chosen(builder)).toMatchObject({ [ITEM.bacon]: null });
  });

  it('não define frações de uma opção desligada', () => {
    const { builder } = build();

    builder.setOptionFractions(ITEM.bacon, [0]);

    expect(chosen(builder)).toEqual({ [ITEM.semBorda]: null });
  });

  it('as opções do pedido saem na ordem do cardápio', () => {
    const { builder } = build();
    builder.toggleOption(ITEM.azeitona);
    builder.toggleOption(ITEM.bacon);
    builder.toggleOption(ITEM.catupiry);

    expect(builder.input.value.options).toEqual([
      { itemId: ITEM.catupiry },
      { itemId: ITEM.bacon },
      { itemId: ITEM.azeitona },
    ]);
  });

  it.each<[string, (builder: Builder) => void]>([
    ['adicionar', (b) => b.addFlavor(FLAVOR.margherita)],
    ['remover', (b) => b.removeFlavor(FLAVOR.calabresa)],
    ['tirar ao trocar de tamanho', (b) => b.applySize(SIZE.pequena, [0])],
  ])('%s um sabor apaga as escolhas por fração, mas não as da pizza inteira', (_name, change) => {
    const { builder } = build();
    builder.requestSize(SIZE.grande);
    add(builder, FLAVOR.calabresa, FLAVOR.portuguesa);
    builder.toggleOption(ITEM.bacon);
    builder.setOptionFractions(ITEM.bacon, [0]);
    builder.toggleOption(ITEM.azeitona);
    // A Pequena aceita um sabor só: sai um dos dois.
    change(builder);

    expect(chosen(builder)).toEqual({ [ITEM.semBorda]: null, [ITEM.azeitona]: null });
  });
});

describe('preço', () => {
  function mockupOrder(change?: (catalog: PublicPizzaCatalog) => void) {
    const { builder } = build(change);
    add(builder, FLAVOR.calabresa, FLAVOR.quatroQueijos);
    builder.toggleOption(ITEM.catupiry);
    builder.toggleOption(ITEM.bacon);
    return builder;
  }

  it('o pedido do mockup, com o detalhamento por grupo', () => {
    const builder = mockupOrder();

    expect(quoteOf(builder).unitPriceCents).toBe(7190);
    expect(builder.breakdown.value).toEqual({
      pizzaCents: 5790,
      groups: [
        { groupId: GROUP.borda, name: 'Borda', cents: 800 },
        { groupId: GROUP.adicionais, name: 'Adicionais', cents: 600 },
      ],
    });
  });

  it('com a regra da média', () => {
    const builder = mockupOrder((c) => {
      c.settings.pricingRule = 'average';
    });

    expect(quoteOf(builder).unitPriceCents).toBe(6790);
  });

  it('um grupo sem custo fica fora do detalhamento', () => {
    const { builder } = build(undefined, FLAVOR.calabresa);

    expect(builder.breakdown.value).toEqual({ pizzaCents: 4990, groups: [] });
  });
});

describe('pruneMissing', () => {
  const reload = (
    catalog: ReturnType<typeof build>['catalog'],
    change: (data: PublicPizzaCatalog) => void,
  ) => {
    const next = structuredClone(catalog.value);
    change(next);
    catalog.value = next;
  };

  it('tira as frações do sabor que sumiu e mantém o resto', () => {
    const { catalog, builder } = largeWithThree();
    builder.toggleOption(ITEM.azeitona);

    reload(catalog, (c) => {
      c.flavors = c.flavors.filter((f) => f.id !== FLAVOR.margherita);
    });
    builder.pruneMissing();

    expect(builder.sizeId.value).toBe(SIZE.grande);
    expect(builder.fractions.value).toEqual([FLAVOR.calabresa, FLAVOR.portuguesa]);
    expect(chosen(builder)).toEqual({ [ITEM.semBorda]: null, [ITEM.azeitona]: null });
    expect(quoteOf(builder).summary).toBe('1/2 Calabresa · 1/2 Portuguesa');
  });

  it('sem o tamanho, volta ao padrão e corta o que não cabe', () => {
    const { catalog, builder } = largeWithThree();

    reload(catalog, (c) => {
      c.sizes = c.sizes.filter((s) => s.id !== SIZE.grande);
    });
    builder.pruneMissing();

    expect(builder.sizeId.value).toBe(SIZE.media);
    expect(builder.fractions.value).toEqual([FLAVOR.calabresa, FLAVOR.margherita]);
  });

  it('um grupo obrigatório que ficou vazio ganha a opção grátis', () => {
    const { catalog, builder } = build(undefined, FLAVOR.calabresa);
    builder.toggleOption(ITEM.catupiry);

    reload(catalog, (c) => {
      c.optionGroups[0]!.items = c.optionGroups[0]!.items.filter((i) => i.id !== ITEM.catupiry);
    });
    builder.pruneMissing();

    expect(chosen(builder)).toEqual({ [ITEM.semBorda]: null });
    expect(builder.result.value.ok).toBe(true);
  });
});
