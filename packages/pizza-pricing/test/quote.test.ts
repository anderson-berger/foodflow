// Critérios de aceite do cálculo: P1–P19 (spec 001, seção 7; tarefa 001/T03).
import { PizzaQuote, type PizzaItemInput, type PublicPizzaCatalog } from '@foodflow/contracts';
import { describe, expect, it } from 'vitest';
import { divHalfUp, quotePizza } from '../src/index.js';
import { CATALOG, ID } from './fixture.js';

type Options = PizzaItemInput['options'];

const NO_CRUST: Options = [{ itemId: ID.noCrust }];

const fractions = (...flavorIds: string[]) =>
  flavorIds.map((flavorId, position) => ({ position, flavorId }));

const input = (overrides: Partial<PizzaItemInput> = {}): PizzaItemInput => ({
  sizeId: ID.medium,
  fractions: fractions(ID.calabresa, ID.fourCheese),
  options: NO_CRUST,
  quantity: 1,
  ...overrides,
});

const catalogWith = (change: (catalog: PublicPizzaCatalog) => void) => {
  const catalog = structuredClone(CATALOG);
  change(catalog);
  return catalog;
};

const average = catalogWith((c) => {
  c.settings.pricingRule = 'average';
});

const quoted = (item: PizzaItemInput, catalog = CATALOG) => {
  const result = quotePizza(catalog, item);
  if (!result.ok) throw new Error(`quote failed: ${result.error}`);
  return result.quote;
};

const large = (options: Options) =>
  input({
    sizeId: ID.large,
    fractions: fractions(ID.calabresa, ID.margherita, ID.fourCheese),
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

describe('quotePizza: preço', () => {
  it('P1: highest cobra a fração mais cara', () => {
    const quote = quoted(input());
    expect(quote.baseCents).toBe(5790);
    expect(PizzaQuote.parse(quote)).toEqual(quote);
  });

  it('P2: average cobra a média', () => {
    expect(quoted(input(), average).baseCents).toBe(5390);
  });

  it('P3: average com sabor repetido arredonda a metade para cima e agrupa o summary', () => {
    const quote = quoted(
      input({
        sizeId: ID.large,
        fractions: fractions(ID.calabresa, ID.calabresa, ID.fourCheese),
      }),
      average,
    );
    expect(quote.baseCents).toBe(6823);
    expect(quote.summary).toBe('2/3 Calabresa · 1/3 4 Queijos');
  });

  it('P4: um sabor só é a pizza inteira', () => {
    const quote = quoted(input({ sizeId: ID.large, fractions: fractions(ID.calabresa) }));
    expect(quote.baseCents).toBe(6490);
    expect(quote.fractions).toEqual([
      { position: 0, flavorId: ID.calabresa, flavorName: 'Calabresa', label: 'Inteira' },
    ]);
  });

  it('P11: full cobra a opção inteira mesmo numa fração só', () => {
    const quote = quoted(large([...NO_CRUST, { itemId: ID.bacon, fractions: [0] }]));
    expect(quote.optionsCents).toBe(800);
  });

  it('P12: proportional cobra a parte das frações', () => {
    const catalog = catalogWith((c) => {
      c.settings.fractionOptionPricing = 'proportional';
    });
    const quote = quoted(large([...NO_CRUST, { itemId: ID.bacon, fractions: [0] }]), catalog);
    expect(quote.optionsCents).toBe(267);
    expect(quote.options[1]).toMatchObject({ fractions: [0], priceCents: 267 });
  });

  it('P18: a quantidade multiplica o unitário', () => {
    const quote = quoted(input({ quantity: 3 }));
    expect(quote.unitPriceCents).toBe(5790);
    expect(quote.totalCents).toBe(17370);
  });

  it('ordena as frações por posição e mantém as opções na ordem da entrada', () => {
    const quote = quoted(
      input({
        fractions: [
          { position: 1, flavorId: ID.fourCheese },
          { position: 0, flavorId: ID.calabresa },
        ],
        options: [{ itemId: ID.bacon }, { itemId: ID.catupiry }],
      }),
    );
    expect(quote.fractions.map((f) => [f.position, f.flavorName, f.label])).toEqual([
      [0, 'Calabresa', '1/2'],
      [1, '4 Queijos', '1/2'],
    ]);
    expect(quote.summary).toBe('1/2 Calabresa · 1/2 4 Queijos');
    expect(quote.options).toEqual([
      {
        itemId: ID.bacon,
        name: 'Bacon',
        groupId: ID.extrasGroup,
        fractions: null,
        priceCents: 600,
      },
      {
        itemId: ID.catupiry,
        name: 'Catupiry',
        groupId: ID.crustGroup,
        fractions: null,
        priceCents: 800,
      },
    ]);
    expect(quote.unitPriceCents).toBe(5790 + 600 + 800);
  });

  it('conta uma opção em duas frações como uma só no limite do grupo', () => {
    const catalog = catalogWith((c) => {
      c.optionGroups[1]!.maxSelect = 1;
    });
    const item = input({ options: [...NO_CRUST, { itemId: ID.bacon, fractions: [0, 1] }] });
    expect(quotePizza(catalog, item).ok).toBe(true);
  });

  it('ignora um grupo sem opções, mesmo com minSelect 1', () => {
    const catalog = catalogWith((c) => {
      c.optionGroups[0]!.items = [];
    });
    expect(quotePizza(catalog, input({ options: [] })).ok).toBe(true);
  });
});

describe('quotePizza: erros', () => {
  it('P5: mais sabores que o tamanho aceita', () => {
    const item = input({ fractions: fractions(ID.calabresa, ID.margherita, ID.fourCheese) });
    expect(quotePizza(CATALOG, item)).toEqual({
      ok: false,
      error: 'too_many_flavors',
      details: { maxFlavors: 2 },
    });
  });

  it('P6: nenhum sabor', () => {
    expect(quotePizza(CATALOG, input({ fractions: [] }))).toEqual({
      ok: false,
      error: 'no_flavors',
    });
  });

  it('P7: mistura de categorias proibida', () => {
    const catalog = catalogWith((c) => {
      c.settings.allowMixedCategories = false;
    });
    const item = input({ fractions: fractions(ID.calabresa, ID.chocolate) });
    expect(quotePizza(catalog, item)).toEqual({
      ok: false,
      error: 'mixed_categories_not_allowed',
    });
  });

  it('P8: duas bordas', () => {
    const item = input({ options: [{ itemId: ID.noCrust }, { itemId: ID.catupiry }] });
    expect(quotePizza(CATALOG, item)).toEqual({
      ok: false,
      error: 'option_group_max_exceeded',
      details: { groupId: ID.crustGroup },
    });
  });

  it('P9: nenhuma borda', () => {
    expect(quotePizza(CATALOG, input({ options: [] }))).toEqual({
      ok: false,
      error: 'option_group_min_not_met',
      details: { groupId: ID.crustGroup },
    });
  });

  it('P10: borda numa fração', () => {
    const item = input({ options: [{ itemId: ID.catupiry, fractions: [0] }] });
    expect(quotePizza(CATALOG, item)).toEqual({
      ok: false,
      error: 'option_not_allowed_per_fraction',
      details: { itemId: ID.catupiry },
    });
  });

  it('P13: a mesma opção na pizza inteira e numa fração', () => {
    const options = [...NO_CRUST, { itemId: ID.bacon }, { itemId: ID.bacon, fractions: [0] }];
    expect(quotePizza(CATALOG, input({ options }))).toEqual({
      ok: false,
      error: 'option_duplicated',
      details: { itemId: ID.bacon },
    });
  });

  it('P14: sabor fora do catálogo', () => {
    expect(quotePizza(CATALOG, input({ fractions: fractions(ID.missing) }))).toEqual({
      ok: false,
      error: 'flavor_not_found',
      details: { flavorId: ID.missing },
    });
  });

  it.each([[[0, 0]], [[0, 2]]])('P15: posições %j', (positions) => {
    const item = input({
      fractions: positions.map((position) => ({ position, flavorId: ID.calabresa })),
    });
    expect(quotePizza(CATALOG, item)).toEqual({ ok: false, error: 'invalid_fraction_positions' });
  });

  it('P16: opção numa fração que não existe', () => {
    const item = large([...NO_CRUST, { itemId: ID.bacon, fractions: [3] }]);
    expect(quotePizza(CATALOG, item)).toEqual({
      ok: false,
      error: 'invalid_fraction_positions',
      details: { itemId: ID.bacon },
    });
  });

  it.each([[[]], [[0, 0]]])('recusa as frações %j numa opção', (positions) => {
    const item = input({ options: [...NO_CRUST, { itemId: ID.bacon, fractions: positions }] });
    expect(quotePizza(CATALOG, item)).toMatchObject({ error: 'invalid_fraction_positions' });
  });

  it('P17: faixa sem preço no tamanho', () => {
    const catalog = catalogWith((c) => {
      c.tiers[1]!.prices = c.tiers[1]!.prices.filter((p) => p.sizeId !== ID.medium);
    });
    expect(quotePizza(catalog, input())).toEqual({
      ok: false,
      error: 'price_not_configured',
      details: { tierId: ID.special },
    });
  });

  it('opção sem preço no tamanho', () => {
    const catalog = catalogWith((c) => {
      c.optionGroups[1]!.items[0]!.prices = [];
    });
    const options = [...NO_CRUST, { itemId: ID.bacon }];
    expect(quotePizza(catalog, input({ options }))).toEqual({
      ok: false,
      error: 'price_not_configured',
      details: { itemId: ID.bacon },
    });
  });

  it('opção fora do catálogo', () => {
    const options = [...NO_CRUST, { itemId: ID.missing }];
    expect(quotePizza(CATALOG, input({ options }))).toEqual({
      ok: false,
      error: 'option_not_found',
      details: { itemId: ID.missing },
    });
  });

  it('B11: sabor esgotado numa meio a meio', () => {
    const catalog = catalogWith((c) => {
      c.flavors.find((f) => f.id === ID.calabresa)!.soldOut = true;
    });
    const item = input({ fractions: fractions(ID.calabresa, ID.margherita) });
    expect(quotePizza(catalog, item)).toEqual({
      ok: false,
      error: 'flavor_sold_out',
      details: { flavorId: ID.calabresa },
    });
  });

  it('B12: opção esgotada', () => {
    const catalog = catalogWith((c) => {
      c.optionGroups[0]!.items.find((i) => i.id === ID.catupiry)!.soldOut = true;
    });
    const options = [{ itemId: ID.catupiry }];
    expect(quotePizza(catalog, input({ options }))).toEqual({
      ok: false,
      error: 'option_sold_out',
      details: { itemId: ID.catupiry },
    });
  });

  it('B13: o inexistente e o repetido vêm antes do esgotado', () => {
    const catalog = catalogWith((c) => {
      c.flavors.find((f) => f.id === ID.calabresa)!.soldOut = true;
      c.optionGroups[0]!.items.find((i) => i.id === ID.catupiry)!.soldOut = true;
    });
    expect(quotePizza(catalog, input({ fractions: fractions(ID.missing, ID.calabresa) }))).toEqual({
      ok: false,
      error: 'flavor_not_found',
      details: { flavorId: ID.missing },
    });
    const options = [{ itemId: ID.catupiry }, { itemId: ID.catupiry }];
    expect(quotePizza(catalog, input({ fractions: fractions(ID.margherita), options }))).toEqual({
      ok: false,
      error: 'option_duplicated',
      details: { itemId: ID.catupiry },
    });
  });

  it('P19: com vários erros, devolve o primeiro da ordem', () => {
    const item = input({ sizeId: ID.missing, fractions: [] });
    expect(quotePizza(CATALOG, item)).toEqual({ ok: false, error: 'size_not_found' });
  });
});
