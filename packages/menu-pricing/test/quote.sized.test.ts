// Forma sized: os casos P1–P19 da 001 (seção 7) traduzidos, com os mesmos valores, mais os da 013 (C1, C2).
import { MenuQuote, type PublicMenu, type SizedItemInput } from '@foodflow/contracts';
import { describe, expect, it } from 'vitest';
import { divHalfUp, quoteItem } from '../src/index.js';
import { ID, MENU } from './fixture.js';

type Options = SizedItemInput['options'];

const NO_CRUST: Options = [{ itemId: ID.noCrust }];

const parts = (...productIds: string[]) =>
  productIds.map((productId, position) => ({ position, productId }));

const input = (overrides: Partial<SizedItemInput> = {}): SizedItemInput => ({
  kind: 'sized',
  sizeId: ID.medium,
  parts: parts(ID.calabresa, ID.fourCheese),
  options: NO_CRUST,
  quantity: 1,
  ...overrides,
});

const menuWith = (change: (menu: PublicMenu) => void) => {
  const menu = structuredClone(MENU);
  change(menu);
  return menu;
};

const productOf = (menu: PublicMenu, id: string) => {
  const found = menu.categories.flatMap((c) => c.products).find((p) => p.id === id);
  if (!found) throw new Error('produto do fixture não encontrado');
  return found;
};

const average = menuWith((c) => {
  c.grids[0]!.pricingRule = 'average';
});

const quoted = (item: SizedItemInput, menu = MENU) => {
  const result = quoteItem(menu, item);
  if (!result.ok) throw new Error(`quote failed: ${result.error}`);
  return result.quote;
};

const large = (options: Options) =>
  input({
    sizeId: ID.large,
    parts: parts(ID.calabresa, ID.margherita, ID.fourCheese),
    options,
  });

describe('divHalfUp', () => {
  it.each([
    [5, 2, 3],
    [4, 3, 1],
    [800, 3, 267],
    [20470, 3, 6823],
  ])('(%i, %i) = %i', (a, b, expected) => {
    expect(divHalfUp(a, b)).toBe(expected);
  });
});

describe('quoteItem sized: preço', () => {
  it('P1: highest cobra a fração mais cara', () => {
    const quote = quoted(input());
    expect(quote.baseCents).toBe(5790);
    expect(MenuQuote.parse(quote)).toEqual(quote);
  });

  it('P2: average cobra a média', () => {
    expect(quoted(input(), average).baseCents).toBe(5390);
  });

  it('P3: average com sabor repetido arredonda a metade para cima e agrupa o summary', () => {
    const quote = quoted(
      input({
        sizeId: ID.large,
        parts: parts(ID.calabresa, ID.calabresa, ID.fourCheese),
      }),
      average,
    );
    expect(quote.baseCents).toBe(6823);
    expect(quote.summary).toBe('2/3 Calabresa · 1/3 4 Queijos');
  });

  it('P4: um sabor só é a pizza inteira', () => {
    const quote = quoted(input({ sizeId: ID.large, parts: parts(ID.calabresa) }));
    expect(quote.baseCents).toBe(6490);
    expect(quote.parts).toEqual([
      { position: 0, productId: ID.calabresa, productName: 'Calabresa', label: 'Inteira' },
    ]);
  });

  it('P11: full cobra a opção inteira mesmo numa fração só', () => {
    const quote = quoted(large([...NO_CRUST, { itemId: ID.bacon, parts: [0] }]));
    expect(quote.optionsCents).toBe(800);
  });

  it('P12: proportional cobra a parte das frações', () => {
    const menu = menuWith((c) => {
      c.grids[0]!.fractionOptionPricing = 'proportional';
    });
    const quote = quoted(large([...NO_CRUST, { itemId: ID.bacon, parts: [0] }]), menu);
    expect(quote.optionsCents).toBe(267);
    expect(quote.options[1]).toMatchObject({ parts: [0], priceCents: 267 });
  });

  it('P18: a quantidade multiplica o unitário', () => {
    const quote = quoted(input({ quantity: 3 }));
    expect(quote.unitPriceCents).toBe(5790);
    expect(quote.totalCents).toBe(17370);
  });

  it('ordena as frações por posição e as opções na ordem dos grupos, não na da entrada', () => {
    const quote = quoted(
      input({
        parts: [
          { position: 1, productId: ID.fourCheese },
          { position: 0, productId: ID.calabresa },
        ],
        options: [{ itemId: ID.bacon }, { itemId: ID.catupiry }],
      }),
    );
    expect(quote.parts.map((f) => [f.position, f.productName, f.label])).toEqual([
      [0, 'Calabresa', '1/2'],
      [1, '4 Queijos', '1/2'],
    ]);
    expect(quote.summary).toBe('1/2 Calabresa · 1/2 4 Queijos');
    expect(quote.options).toEqual([
      {
        itemId: ID.catupiry,
        name: 'Catupiry',
        groupId: ID.crustGroup,
        parts: null,
        priceCents: 800,
      },
      {
        itemId: ID.bacon,
        name: 'Bacon',
        groupId: ID.extrasGroup,
        parts: null,
        priceCents: 600,
      },
    ]);
    expect(quote.unitPriceCents).toBe(5790 + 600 + 800);
  });

  it('conta uma opção em duas frações como uma só no limite do grupo', () => {
    const menu = menuWith((c) => {
      c.optionGroups[1]!.maxSelect = 1;
    });
    const item = input({ options: [...NO_CRUST, { itemId: ID.bacon, parts: [0, 1] }] });
    expect(quoteItem(menu, item).ok).toBe(true);
  });

  it('ignora um grupo sem opções, mesmo com minSelect 1', () => {
    const menu = menuWith((c) => {
      c.optionGroups[0]!.items = [];
    });
    expect(quoteItem(menu, input({ options: [] })).ok).toBe(true);
  });
});

describe('quoteItem sized: erros', () => {
  it('P5: mais sabores que o tamanho aceita', () => {
    const item = input({ parts: parts(ID.calabresa, ID.margherita, ID.fourCheese) });
    expect(quoteItem(MENU, item)).toEqual({
      ok: false,
      error: 'too_many_parts',
      details: { maxParts: 2 },
    });
  });

  it('P6: nenhum sabor', () => {
    expect(quoteItem(MENU, input({ parts: [] }))).toEqual({
      ok: false,
      error: 'no_parts',
    });
  });

  it('P7: mistura de categorias proibida', () => {
    const menu = menuWith((c) => {
      c.grids[0]!.allowMixedCategories = false;
    });
    const item = input({ parts: parts(ID.calabresa, ID.chocolate) });
    expect(quoteItem(menu, item)).toEqual({
      ok: false,
      error: 'mixed_categories_not_allowed',
    });
  });

  it('P8: duas bordas', () => {
    const item = input({ options: [{ itemId: ID.noCrust }, { itemId: ID.catupiry }] });
    expect(quoteItem(MENU, item)).toEqual({
      ok: false,
      error: 'option_group_max_exceeded',
      details: { groupId: ID.crustGroup },
    });
  });

  it('P9: nenhuma borda', () => {
    expect(quoteItem(MENU, input({ options: [] }))).toEqual({
      ok: false,
      error: 'option_group_min_not_met',
      details: { groupId: ID.crustGroup },
    });
  });

  it('P10: borda numa fração', () => {
    const item = input({ options: [{ itemId: ID.catupiry, parts: [0] }] });
    expect(quoteItem(MENU, item)).toEqual({
      ok: false,
      error: 'option_not_allowed_per_part',
      details: { itemId: ID.catupiry },
    });
  });

  it('P13: a mesma opção na pizza inteira e numa fração', () => {
    const options = [...NO_CRUST, { itemId: ID.bacon }, { itemId: ID.bacon, parts: [0] }];
    expect(quoteItem(MENU, input({ options }))).toEqual({
      ok: false,
      error: 'option_duplicated',
      details: { itemId: ID.bacon },
    });
  });

  it('P14: sabor fora do catálogo', () => {
    expect(quoteItem(MENU, input({ parts: parts(ID.missing) }))).toEqual({
      ok: false,
      error: 'product_not_found',
      details: { productId: ID.missing },
    });
  });

  it.each([[[0, 0]], [[0, 2]]])('P15: posições %j', (positions) => {
    const item = input({
      parts: positions.map((position) => ({ position, productId: ID.calabresa })),
    });
    expect(quoteItem(MENU, item)).toEqual({ ok: false, error: 'invalid_part_positions' });
  });

  it('P16: opção numa fração que não existe', () => {
    const item = large([...NO_CRUST, { itemId: ID.bacon, parts: [3] }]);
    expect(quoteItem(MENU, item)).toEqual({
      ok: false,
      error: 'invalid_part_positions',
      details: { itemId: ID.bacon },
    });
  });

  it.each([[[]], [[0, 0]]])('recusa as frações %j numa opção', (positions) => {
    const item = input({ options: [...NO_CRUST, { itemId: ID.bacon, parts: positions }] });
    expect(quoteItem(MENU, item)).toMatchObject({ error: 'invalid_part_positions' });
  });

  it('P17: faixa sem preço no tamanho', () => {
    const menu = menuWith((c) => {
      const fourCheese = productOf(c, ID.fourCheese);
      fourCheese.prices = fourCheese.prices.filter((p) => p.sizeId !== ID.medium);
    });
    expect(quoteItem(menu, input())).toEqual({
      ok: false,
      error: 'price_not_configured',
      details: { productId: ID.fourCheese },
    });
  });

  it('opção sem preço no tamanho', () => {
    const menu = menuWith((c) => {
      c.optionGroups[1]!.items[0]!.prices = [];
    });
    const options = [...NO_CRUST, { itemId: ID.bacon }];
    expect(quoteItem(menu, input({ options }))).toEqual({
      ok: false,
      error: 'price_not_configured',
      details: { itemId: ID.bacon },
    });
  });

  it('opção fora do catálogo', () => {
    const options = [...NO_CRUST, { itemId: ID.missing }];
    expect(quoteItem(MENU, input({ options }))).toEqual({
      ok: false,
      error: 'option_not_found',
      details: { itemId: ID.missing },
    });
  });

  it('B11: sabor esgotado numa meio a meio', () => {
    const menu = menuWith((c) => {
      productOf(c, ID.calabresa).soldOut = true;
    });
    const item = input({ parts: parts(ID.calabresa, ID.margherita) });
    expect(quoteItem(menu, item)).toEqual({
      ok: false,
      error: 'product_sold_out',
      details: { productId: ID.calabresa },
    });
  });

  it('B12: opção esgotada', () => {
    const menu = menuWith((c) => {
      c.optionGroups[0]!.items.find((i) => i.id === ID.catupiry)!.soldOut = true;
    });
    const options = [{ itemId: ID.catupiry }];
    expect(quoteItem(menu, input({ options }))).toEqual({
      ok: false,
      error: 'option_sold_out',
      details: { itemId: ID.catupiry },
    });
  });

  it('B13: o inexistente e o repetido vêm antes do esgotado', () => {
    const menu = menuWith((c) => {
      productOf(c, ID.calabresa).soldOut = true;
      c.optionGroups[0]!.items.find((i) => i.id === ID.catupiry)!.soldOut = true;
    });
    expect(quoteItem(menu, input({ parts: parts(ID.missing, ID.calabresa) }))).toEqual({
      ok: false,
      error: 'product_not_found',
      details: { productId: ID.missing },
    });
    const options = [{ itemId: ID.catupiry }, { itemId: ID.catupiry }];
    expect(quoteItem(menu, input({ parts: parts(ID.margherita), options }))).toEqual({
      ok: false,
      error: 'option_duplicated',
      details: { itemId: ID.catupiry },
    });
  });

  it('P19: com vários erros, devolve o primeiro da ordem', () => {
    const item = input({ sizeId: ID.missing, parts: [] });
    expect(quoteItem(MENU, item)).toEqual({ ok: false, error: 'size_not_found' });
  });
});

describe('quoteItem sized: casos da 013', () => {
  it('C2: meio a meio de Salgadas e Doces com a mistura permitida', () => {
    const quote = quoted(input({ parts: parts(ID.calabresa, ID.chocolate) }));
    expect(quote.baseCents).toBe(4990);
    expect(quote.kind).toBe('sized');
    expect(quote.label).toBe('Média');
    expect(quote.pricingRule).toBe('highest');
    expect(quote.summary).toBe('1/2 Calabresa · 1/2 Chocolate');
    expect(MenuQuote.parse(quote)).toEqual(quote);
  });

  it('C2: meio a meio de Salgadas e Doces com a mistura proibida', () => {
    const menu = menuWith((c) => {
      c.grids[0]!.allowMixedCategories = false;
    });
    const item = input({ parts: parts(ID.calabresa, ID.chocolate) });
    expect(quoteItem(menu, item)).toEqual({ ok: false, error: 'mixed_categories_not_allowed' });
    // Na mesma categoria, passa.
    expect(quoteItem(menu, input({ parts: parts(ID.calabresa, ID.margherita) })).ok).toBe(true);
  });

  it('um produto com preço próprio diferente da faixa', () => {
    const menu = menuWith((c) => {
      productOf(c, ID.calabresa).prices = [
        { sizeId: ID.medium, priceCents: 5100 },
        { sizeId: ID.large, priceCents: 6900 },
      ];
    });
    const item = input({ parts: parts(ID.calabresa, ID.margherita) });
    const result = quoteItem(menu, item);
    expect(result).toMatchObject({ ok: true, quote: { baseCents: 5100 } });
    expect(quoted(item).baseCents).toBe(4990);
  });

  it('parte de Bebidas num tamanho da grade', () => {
    expect(quoteItem(MENU, input({ parts: parts(ID.coke) }))).toEqual({
      ok: false,
      error: 'grid_mismatch',
      details: { productId: ID.coke },
    });
  });

  it('grupo de uma categoria que não é de nenhuma parte', () => {
    // Adicionais é só das Salgadas: com Chocolate, a opção não existe no item.
    const item = input({
      parts: parts(ID.chocolate),
      options: [...NO_CRUST, { itemId: ID.bacon }],
    });
    expect(quoteItem(MENU, item)).toEqual({
      ok: false,
      error: 'option_not_found',
      details: { itemId: ID.bacon },
    });
  });

  it('o grupo da categoria de uma das partes vale para o item', () => {
    const item = input({
      parts: parts(ID.calabresa, ID.chocolate),
      options: [...NO_CRUST, { itemId: ID.bacon }],
    });
    expect(quoteItem(MENU, item).ok).toBe(true);
  });

  it('o grupo ligado ao produto vale, e um grupo desconhecido é ignorado', () => {
    const menu = menuWith((c) => {
      productOf(c, ID.chocolate).optionGroupIds = [ID.extrasGroup, ID.missing];
    });
    const item = input({
      parts: parts(ID.chocolate),
      options: [...NO_CRUST, { itemId: ID.bacon }],
    });
    expect(quoteItem(menu, item).ok).toBe(true);
  });
});

describe('quoteItem sized: ordem das opções', () => {
  const OLIVE = '01a227dd-5ac1-7f50-8e7d-ff8cacfb9999';
  const withOlive = menuWith((c) => {
    const extras = c.optionGroups.find((g) => g.id === ID.extrasGroup)!;
    extras.items.push({ ...extras.items[0]!, id: OLIVE, name: 'Azeitona' });
  });
  const names = (item: SizedItemInput, menu = withOlive) =>
    quoted(item, menu).options.map((option) => option.name);

  it('opções fora de ordem saem na ordem dos grupos e, dentro do grupo, na do grupo', () => {
    const ordered = input({
      options: [{ itemId: ID.noCrust }, { itemId: ID.bacon }, { itemId: OLIVE }],
    });
    const shuffled = input({
      options: [{ itemId: OLIVE }, { itemId: ID.bacon }, { itemId: ID.noCrust }],
    });

    expect(names(ordered)).toEqual(['Sem borda', 'Bacon', 'Azeitona']);
    expect(names(shuffled)).toEqual(['Sem borda', 'Bacon', 'Azeitona']);
    expect(quoted(shuffled, withOlive)).toEqual(quoted(ordered, withOlive));
  });

  it('a opção por parte fica junto das outras do grupo, e o preço não muda', () => {
    const item = input({
      options: [{ itemId: OLIVE, parts: [1] }, { itemId: ID.bacon, parts: [0] }, ...NO_CRUST],
    });

    const quote = quoted(item, withOlive);

    expect(quote.options.map((o) => [o.name, o.parts])).toEqual([
      ['Sem borda', null],
      ['Bacon', [0]],
      ['Azeitona', [1]],
    ]);
    expect(quote.optionsCents).toBe(quote.options.reduce((sum, o) => sum + o.priceCents, 0));
  });
});
