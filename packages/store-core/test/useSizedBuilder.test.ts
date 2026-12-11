// As regras do montador de tamanho e partes (spec 013, 4.6 e 9). Traduz os casos do
// usePizzaBuilder.test.ts e do usePizzaBuilder.soldout.test.ts para o cardápio novo.
import type { PublicMenu } from '@foodflow/contracts';
import { describe, expect, it } from 'vitest';
import { shallowRef } from 'vue';
import { useSizedBuilder } from '../src/index.js';
import { DEMO_MENU, MENU_ID as ID } from '../testing/index.js';

const productIn = (menu: PublicMenu, id: string) =>
  menu.categories.flatMap((c) => c.products).find((p) => p.id === id)!;

function build(change?: (menu: PublicMenu) => void, productId: string = ID.calabresa) {
  const data = structuredClone(DEMO_MENU);
  change?.(data);
  const menu = shallowRef(data);
  return { menu, builder: useSizedBuilder(menu, productId) };
}

type Builder = ReturnType<typeof build>['builder'];

const add = (builder: Builder, ...ids: string[]) => ids.forEach((id) => builder.addPart(id));

const quoteOf = (builder: Builder) => {
  const result = builder.result.value;
  if (!result.ok) throw new Error(`quote failed: ${result.error}`);
  return result.quote;
};

const chosen = (builder: Builder) => Object.fromEntries(builder.options.value);

/** Sem produto de partida: o montador nasce sem partes, como o usePizzaBuilder sem ?sabor=. */
const empty = (change?: (menu: PublicMenu) => void) => build(change, ID.coca);

function largeWithThree() {
  const { menu, builder } = build();
  builder.requestSize(ID.grande);
  add(builder, ID.margherita, ID.portuguesa);
  return { menu, builder };
}

describe('inicialização', () => {
  it('começa na Média, com o produto na posição 0 e a borda grátis', () => {
    const { builder } = build();

    expect(builder.sizeId.value).toBe(ID.media);
    expect(builder.parts.value).toEqual([ID.calabresa]);
    expect(chosen(builder)).toEqual({ [ID.semBorda]: null });
    expect(builder.input.value).toMatchObject({
      kind: 'sized',
      quantity: 1,
      parts: [{ position: 0, productId: ID.calabresa }],
    });
    expect(builder.partLabel.value).toBe('sabor');
    expect(builder.partLabelPlural.value).toBe('sabores');
  });

  it('sem partes, a cotação ainda não vale e o detalhamento é nulo', () => {
    const { builder } = build((m) => {
      productIn(m, ID.calabresa).soldOut = true;
    });

    expect(builder.parts.value).toEqual([]);
    expect(builder.result.value).toEqual({ ok: false, error: 'no_parts' });
    expect(builder.breakdown.value).toBeNull();
  });

  it('um produto esgotado de partida não entra', () => {
    const { builder } = build((m) => {
      productIn(m, ID.calabresa).soldOut = true;
    });

    expect(builder.parts.value).toEqual([]);
  });

  it('sem tamanho divisível, começa no primeiro', () => {
    const { builder } = build((m) => {
      m.grids[0]!.sizes.forEach((s) => (s.maxParts = 1));
    });

    expect(builder.sizeId.value).toBe(ID.pequena);
  });
});

describe('contador de partes', () => {
  it('repete o produto e não passa do limite', () => {
    const { builder: grande } = build();
    grande.requestSize(ID.grande);

    add(grande, ID.calabresa, ID.margherita);

    expect(quoteOf(grande).summary).toBe('2/3 Calabresa · 1/3 Margherita');
    expect(grande.isFull.value).toBe(true);
    expect(grande.countOf(ID.calabresa)).toBe(2);

    grande.addPart(ID.portuguesa);

    expect(grande.parts.value).toEqual([ID.calabresa, ID.calabresa, ID.margherita]);
  });

  it('removePart tira a posição, e as seguintes sobem', () => {
    const { builder } = build();
    builder.requestSize(ID.grande);
    add(builder, ID.calabresa, ID.margherita);

    builder.removePart(0);

    expect(builder.input.value.parts).toEqual([
      { position: 0, productId: ID.calabresa },
      { position: 1, productId: ID.margherita },
    ]);
  });

  it('removePart de uma posição que não existe não faz nada', () => {
    const { builder } = build();

    builder.removePart(3);

    expect(builder.parts.value).toEqual([ID.calabresa]);
  });

  it('na Pequena, escolher outro produto troca o atual', () => {
    const { builder } = build();
    builder.requestSize(ID.pequena);

    add(builder, ID.calabresa, ID.margherita);

    expect(builder.parts.value).toEqual([ID.margherita]);
  });
});

describe('troca de tamanho', () => {
  it('para um tamanho onde não cabe, pede quantas tirar e não troca', () => {
    const { builder } = largeWithThree();

    expect(builder.requestSize(ID.media)).toEqual({ ok: false, mustRemove: 1 });
    expect(builder.sizeId.value).toBe(ID.grande);
    expect(builder.parts.value).toHaveLength(3);
  });

  it('applySize tira as posições escolhidas e renumera', () => {
    const { builder } = largeWithThree();

    builder.applySize(ID.media, [0]);

    expect(builder.sizeId.value).toBe(ID.media);
    expect(builder.input.value.parts).toEqual([
      { position: 0, productId: ID.margherita },
      { position: 1, productId: ID.portuguesa },
    ]);
  });

  it.each<[string, number[]]>([
    ['de menos', []],
    ['demais', [0, 1]],
    ['inexistente', [5]],
  ])('applySize com posição %s é erro de programação', (_name, positions) => {
    const { builder } = largeWithThree();

    expect(() => builder.applySize(ID.media, positions)).toThrow();
    expect(builder.sizeId.value).toBe(ID.grande);
  });

  it('quando cabe, troca direto e mantém as escolhas por parte', () => {
    const { builder } = build();
    add(builder, ID.margherita);
    builder.toggleOption(ID.bacon);
    builder.setOptionParts(ID.bacon, [1]);

    expect(builder.requestSize(ID.grande)).toEqual({ ok: true });
    expect(chosen(builder)).toMatchObject({ [ID.bacon]: [1] });
  });
});

describe('categorias e grades', () => {
  const noMix = (m: PublicMenu) => {
    m.grids[0]!.allowMixedCategories = false;
  };

  it('com a mistura proibida, trava a categoria da primeira parte', () => {
    const { builder } = build(noMix);

    expect(builder.lockedCategoryId.value).toBe(ID.catSalgadas);
    expect(builder.canAddPart(ID.romeu)).toBe(false);
    expect(builder.canAddPart(ID.margherita)).toBe(true);

    builder.addPart(ID.romeu);
    expect(builder.parts.value).toEqual([ID.calabresa]);

    builder.removePart(0);
    expect(builder.lockedCategoryId.value).toBeNull();
    builder.addPart(ID.romeu);
    expect(builder.lockedCategoryId.value).toBe(ID.catDoces);
  });

  it('com a mistura permitida, uma parte de outra categoria da mesma grade entra', () => {
    const { builder } = build();

    expect(builder.lockedCategoryId.value).toBeNull();
    builder.addPart(ID.romeu);

    expect(builder.parts.value).toEqual([ID.calabresa, ID.romeu]);
    expect(quoteOf(builder).summary).toBe('1/2 Calabresa · 1/2 Romeu e Julieta');
  });

  it('na Pequena a trava não vale: trocar de categoria é trocar a parte', () => {
    const { builder } = build(noMix);
    builder.requestSize(ID.pequena);

    expect(builder.lockedCategoryId.value).toBeNull();
    builder.addPart(ID.romeu);

    expect(builder.parts.value).toEqual([ID.romeu]);
  });

  it('um produto de outra grade é recusado', () => {
    const { builder } = build((m) => {
      m.grids.push({ ...structuredClone(m.grids[0]!), id: '00000000-0000-7000-a000-0000000000a1' });
      m.categories.push({
        id: '00000000-0000-7000-a000-0000000000a2',
        name: 'Calzones',
        gridId: '00000000-0000-7000-a000-0000000000a1',
        optionGroupIds: [],
        products: [{ ...productIn(m, ID.margherita), id: '00000000-0000-7000-a000-0000000000a3' }],
      });
    });

    expect(builder.canAddPart('00000000-0000-7000-a000-0000000000a3')).toBe(false);
    builder.addPart('00000000-0000-7000-a000-0000000000a3');
    expect(builder.parts.value).toEqual([ID.calabresa]);
  });

  it('um produto sem grade ou que não existe é recusado', () => {
    const { builder } = build();

    expect(builder.canAddPart(ID.coca)).toBe(false);
    expect(builder.canAddPart('00000000-0000-7000-a000-999999999999')).toBe(false);
  });

  it('um produto sem grade, como partida, deixa o montador vazio', () => {
    const { builder } = empty();

    expect(builder.grid.value).toBeNull();
    expect(builder.sizes.value).toEqual([]);
    expect(builder.sizeId.value).toBe('');
  });
});

describe('opções', () => {
  it('num grupo de escolha única, uma desliga a outra', () => {
    const { builder } = build();

    builder.toggleOption(ID.catupiry);

    expect(chosen(builder)).toEqual({ [ID.catupiry]: null });
  });

  it('um grupo obrigatório não fica vazio', () => {
    const { builder } = build();

    builder.toggleOption(ID.semBorda);

    expect(chosen(builder)).toEqual({ [ID.semBorda]: null });
  });

  it('liga e desliga um adicional, sem passar do máximo do grupo', () => {
    const { builder } = build((m) => {
      m.optionGroups[1]!.maxSelect = 2;
      m.optionGroups[1]!.items.push({
        id: 'extra',
        name: 'Extra',
        priceCents: null,
        prices: [],
        productId: null,
        variantId: null,
        soldOut: false,
      });
    });

    builder.toggleOption(ID.bacon);
    builder.toggleOption(ID.azeitona);
    builder.toggleOption('extra');
    expect(Object.keys(chosen(builder))).toEqual([ID.semBorda, ID.bacon, ID.azeitona]);

    builder.toggleOption(ID.bacon);
    expect(Object.keys(chosen(builder))).toEqual([ID.semBorda, ID.azeitona]);
  });

  it('ordena as partes, e a lista vazia volta para o item inteiro', () => {
    const { builder } = build();
    add(builder, ID.margherita);
    builder.toggleOption(ID.bacon);

    builder.setOptionParts(ID.bacon, [1, 0, 1]);
    expect(chosen(builder)).toMatchObject({ [ID.bacon]: [0, 1] });

    builder.setOptionParts(ID.bacon, []);
    expect(chosen(builder)).toMatchObject({ [ID.bacon]: null });
  });

  it('não define partes de uma opção desligada', () => {
    const { builder } = build();

    builder.setOptionParts(ID.bacon, [0]);

    expect(chosen(builder)).toEqual({ [ID.semBorda]: null });
  });

  it('escolha por parte só vale em grupo com allowPerPart', () => {
    const { builder } = build();
    builder.toggleOption(ID.catupiry);

    builder.setOptionParts(ID.catupiry, [0]);

    expect(chosen(builder)).toEqual({ [ID.catupiry]: null });
  });

  it('as opções do pedido saem na ordem do cardápio', () => {
    const { builder } = build();
    builder.toggleOption(ID.azeitona);
    builder.toggleOption(ID.bacon);
    builder.toggleOption(ID.catupiry);

    expect(builder.input.value.options).toEqual([
      { itemId: ID.catupiry },
      { itemId: ID.bacon },
      { itemId: ID.azeitona },
    ]);
  });

  it('a escolha por parte vai no input como parts', () => {
    const { builder } = build();
    add(builder, ID.margherita);
    builder.toggleOption(ID.bacon);
    builder.setOptionParts(ID.bacon, [1]);

    expect(builder.input.value.options).toEqual([
      { itemId: ID.semBorda },
      { itemId: ID.bacon, parts: [1] },
    ]);
  });

  it.each<[string, (builder: Builder) => void]>([
    ['adicionar', (b) => b.addPart(ID.margherita)],
    ['remover', (b) => b.removePart(0)],
    ['tirar ao trocar de tamanho', (b) => b.applySize(ID.pequena, [0])],
  ])('%s uma parte apaga as escolhas por parte, mas não as do item inteiro', (_name, change) => {
    const { builder } = build();
    builder.requestSize(ID.grande);
    add(builder, ID.portuguesa);
    builder.toggleOption(ID.bacon);
    builder.setOptionParts(ID.bacon, [0]);
    builder.toggleOption(ID.azeitona);
    // A Pequena aceita uma parte só: sai uma das duas.
    change(builder);

    expect(chosen(builder)).toEqual({ [ID.semBorda]: null, [ID.azeitona]: null });
  });

  it('a parte de uma categoria sem o grupo tira a opção dele e traz a do grupo obrigatório', () => {
    const { builder } = build((m) => {
      // Os Doces não têm Adicionais nem Borda; a Borda obrigatória só vem da categoria Salgadas.
      m.categories[1]!.optionGroupIds = [];
    });
    builder.toggleOption(ID.bacon);
    expect(chosen(builder)).toEqual({ [ID.semBorda]: null, [ID.bacon]: null });

    builder.addPart(ID.romeu);
    // Salgadas continua na lista: os grupos do item são a união.
    expect(chosen(builder)).toEqual({ [ID.semBorda]: null, [ID.bacon]: null });

    builder.removePart(0);
    expect(builder.parts.value).toEqual([ID.romeu]);
    expect(builder.groups.value).toEqual([]);
    expect(chosen(builder)).toEqual({});
  });
});

describe('preço', () => {
  function mockupOrder(change?: (menu: PublicMenu) => void) {
    const { builder } = build(change);
    add(builder, ID.quatroQueijos);
    builder.toggleOption(ID.catupiry);
    builder.toggleOption(ID.bacon);
    return builder;
  }

  it('o pedido do mockup, com o detalhamento por grupo', () => {
    const builder = mockupOrder();

    expect(quoteOf(builder).unitPriceCents).toBe(7190);
    expect(builder.breakdown.value).toEqual({
      baseCents: 5790,
      groups: [
        { groupId: ID.bordaGroup, name: 'Borda', cents: 800 },
        { groupId: ID.extrasGroup, name: 'Adicionais', cents: 600 },
      ],
    });
  });

  it('com a regra da média', () => {
    const builder = mockupOrder((m) => {
      m.grids[0]!.pricingRule = 'average';
    });

    expect(quoteOf(builder).unitPriceCents).toBe(6790);
  });

  it('um grupo sem custo fica fora do detalhamento', () => {
    const { builder } = build();

    expect(builder.breakdown.value).toEqual({ baseCents: 4990, groups: [] });
  });
});

describe('esgotado', () => {
  it('um produto esgotado não pode ser adicionado', () => {
    const { builder } = build((m) => {
      productIn(m, ID.margherita).soldOut = true;
    });

    expect(builder.canAddPart(ID.margherita)).toBe(false);
    expect(builder.canAddPart(ID.portuguesa)).toBe(true);
    builder.addPart(ID.margherita);
    expect(builder.parts.value).toEqual([ID.calabresa]);
  });

  it('a opção grátis esgotada de um grupo obrigatório não é pré-selecionada', () => {
    const { builder } = build((m) => {
      m.optionGroups[0]!.items[0]!.soldOut = true;
    });

    expect([...builder.options.value.keys()]).toEqual([]);
  });

  it('uma opção esgotada não liga', () => {
    const { builder } = build((m) => {
      m.optionGroups[1]!.items[0]!.soldOut = true; // Bacon
    });

    builder.toggleOption(ID.bacon);
    expect(builder.options.value.has(ID.bacon)).toBe(false);
    builder.toggleOption(ID.azeitona);
    expect(builder.options.value.has(ID.azeitona)).toBe(true);
  });
});

describe('prune', () => {
  const reload = (menu: ReturnType<typeof build>['menu'], change: (data: PublicMenu) => void) => {
    const next = structuredClone(menu.value);
    change(next);
    menu.value = next;
  };

  it('tira as partes do produto que sumiu e mantém o resto', () => {
    const { menu, builder } = largeWithThree();
    builder.toggleOption(ID.azeitona);

    reload(menu, (m) => {
      m.categories[0]!.products = m.categories[0]!.products.filter((p) => p.id !== ID.margherita);
    });
    builder.prune();

    expect(builder.sizeId.value).toBe(ID.grande);
    expect(builder.parts.value).toEqual([ID.calabresa, ID.portuguesa]);
    expect(chosen(builder)).toEqual({ [ID.semBorda]: null, [ID.azeitona]: null });
    expect(quoteOf(builder).summary).toBe('1/2 Calabresa · 1/2 Portuguesa');
  });

  it('tira a parte e a opção que esgotaram', () => {
    const { menu, builder } = build();
    add(builder, ID.margherita);
    builder.toggleOption(ID.bacon);

    reload(menu, (m) => {
      productIn(m, ID.calabresa).soldOut = true;
      m.optionGroups[1]!.items[0]!.soldOut = true;
    });
    builder.prune();

    expect(builder.parts.value).toEqual([ID.margherita]);
    expect(builder.options.value.has(ID.bacon)).toBe(false);
  });

  it('sem o tamanho, volta ao padrão e corta o que não cabe', () => {
    const { menu, builder } = largeWithThree();

    reload(menu, (m) => {
      m.grids[0]!.sizes = m.grids[0]!.sizes.filter((s) => s.id !== ID.grande);
    });
    builder.prune();

    expect(builder.sizeId.value).toBe(ID.media);
    expect(builder.parts.value).toEqual([ID.calabresa, ID.margherita]);
  });

  it('um grupo obrigatório que ficou vazio ganha a opção grátis', () => {
    const { menu, builder } = build();
    builder.toggleOption(ID.catupiry);

    reload(menu, (m) => {
      m.optionGroups[0]!.items = m.optionGroups[0]!.items.filter((i) => i.id !== ID.catupiry);
    });
    builder.prune();

    expect(chosen(builder)).toEqual({ [ID.semBorda]: null });
    expect(builder.result.value.ok).toBe(true);
  });
});

describe('ordem das opções no resumo do item', () => {
  it('saem na ordem dos grupos e, dentro do grupo, na ordem dele, não na do toque', () => {
    const { builder } = build();

    // Tocadas ao contrário: extras (azeitona, bacon) antes da borda (catupiry).
    builder.toggleOption(ID.azeitona);
    builder.toggleOption(ID.bacon);
    builder.toggleOption(ID.catupiry);

    const names = quoteOf(builder).options.map((option) => option.name);
    expect(names).toEqual(['Catupiry', 'Bacon', 'Azeitona preta']);
    expect(builder.input.value.options.map((option) => option.itemId)).toEqual([
      ID.catupiry,
      ID.bacon,
      ID.azeitona,
    ]);
  });
});
