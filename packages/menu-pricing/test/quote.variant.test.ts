// Forma variant: os casos Q1–Q17 da 004 (seção 14.1) traduzidos, com os mesmos valores,
// mais os da 013 (combo e produto de grade).
import { MenuQuote, type PublicMenu, type VariantItemInput } from '@foodflow/contracts';
import { describe, expect, it } from 'vitest';
import { quoteItem } from '../src/index.js';
import { ID as BASE, MENU as BASE_MENU } from './fixture.js';

const uuid = (n: number) => `00000000-0000-7000-8000-${String(n).padStart(12, '0')}`;

// O cardápio base mais o que os casos da 004 pedem: Pudim com calda, o grupo Ponto no
// X-Bacon e o Bacon como terceiro adicional.
const ID = {
  ...BASE,
  catDesserts: uuid(60),
  pudding: uuid(61),
  puddingSlice: uuid(62),
  syrupGroup: uuid(63),
  doneGroup: uuid(64),
  chocolateSyrup: uuid(65),
  caramel: uuid(66),
  rare: uuid(67),
  medium: uuid(68),
  burgerBacon: uuid(69),
} as const;

const flat = (id: string, name: string, priceCents: number) => ({
  id,
  name,
  priceCents,
  prices: [],
  productId: null,
  variantId: null,
  soldOut: false,
});

const MENU: PublicMenu = structuredClone(BASE_MENU);
MENU.categories.push({
  id: ID.catDesserts,
  name: 'Sobremesas',
  gridId: null,
  optionGroupIds: [],
  products: [
    {
      id: ID.pudding,
      name: 'Pudim',
      description: '',
      ingredients: [],
      color: null,
      featured: false,
      photoUrl: null,
      soldOut: false,
      prices: [],
      variants: [{ id: ID.puddingSlice, name: 'Fatia', priceCents: 1200, soldOut: false }],
      optionGroupIds: [ID.syrupGroup],
    },
  ],
});
MENU.optionGroups.push(
  {
    id: ID.syrupGroup,
    name: 'Calda extra',
    minSelect: 0,
    maxSelect: 1,
    gridId: null,
    allowPerPart: false,
    items: [flat(ID.chocolateSyrup, 'Chocolate', 200), flat(ID.caramel, 'Caramelo', 200)],
  },
  {
    id: ID.doneGroup,
    name: 'Ponto',
    minSelect: 1,
    maxSelect: 1,
    gridId: null,
    allowPerPart: false,
    items: [flat(ID.rare, 'Mal passado', 0), flat(ID.medium, 'Ao ponto', 0)],
  },
);
MENU.optionGroups
  .find((g) => g.id === ID.addonsGroup)!
  .items.push(flat(ID.burgerBacon, 'Bacon', 500));
const xBaconProduct = MENU.categories.flatMap((c) => c.products).find((p) => p.id === ID.xBacon)!;
xBaconProduct.optionGroupIds = [ID.doneGroup, ID.addonsGroup];

const input = (overrides: Partial<VariantItemInput> = {}): VariantItemInput => ({
  kind: 'variant',
  productId: ID.coke,
  variantId: ID.coke2l,
  options: [],
  quantity: 1,
  ...overrides,
});

const burger = (overrides: Partial<VariantItemInput> = {}): VariantItemInput =>
  input({
    productId: ID.xBacon,
    variantId: ID.xBaconOnly,
    options: [{ itemId: ID.medium }],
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

const itemOf = (menu: PublicMenu, id: string) => {
  const found = menu.optionGroups.flatMap((group) => group.items).find((item) => item.id === id);
  if (!found) throw new Error('opção do fixture não encontrada');
  return found;
};

const errorOf = (menu: PublicMenu, item: VariantItemInput) => {
  const result = quoteItem(menu, item);
  if (result.ok) throw new Error('esperava erro');
  return result;
};

describe('quoteItem variant', () => {
  it('Q1: Coca-Cola 2 L sem opções', () => {
    const result = quoteItem(MENU, input());
    expect(result).toMatchObject({
      ok: true,
      quote: { unitPriceCents: 1400, label: '2 L', summary: 'Coca-Cola · 2 L' },
    });
  });

  it('Q2: Pudim (variação única) + Chocolate', () => {
    const result = quoteItem(
      MENU,
      input({
        productId: ID.pudding,
        variantId: ID.puddingSlice,
        options: [{ itemId: ID.chocolateSyrup }],
      }),
    );
    expect(result).toMatchObject({
      ok: true,
      quote: { unitPriceCents: 1400, label: null, summary: 'Pudim + Chocolate' },
    });
  });

  it('Q3: quantity 3 multiplica o unitário', () => {
    const result = quoteItem(MENU, input({ quantity: 3 }));
    expect(result).toMatchObject({ ok: true, quote: { unitPriceCents: 1400, totalCents: 4200 } });
  });

  it('Q4: produto inexistente', () => {
    expect(errorOf(MENU, input({ productId: ID.missing })).error).toBe('product_not_found');
  });

  it('Q5: produto esgotado', () => {
    const menu = menuWith((c) => {
      productOf(c, ID.coke).soldOut = true;
    });
    expect(errorOf(menu, input()).error).toBe('product_sold_out');
  });

  it('Q6: variação de outro produto', () => {
    expect(errorOf(MENU, input({ variantId: ID.puddingSlice })).error).toBe('variant_not_found');
  });

  it('Q7: variação esgotada', () => {
    const menu = menuWith((c) => {
      const found = productOf(c, ID.coke).variants.find((v) => v.id === ID.coke2l);
      if (found) found.soldOut = true;
    });
    expect(errorOf(menu, input()).error).toBe('variant_sold_out');
  });

  it('Q8: opção de um grupo não ligado ao produto', () => {
    expect(errorOf(MENU, burger({ options: [{ itemId: ID.chocolateSyrup }] })).error).toBe(
      'option_not_found',
    );
  });

  it('Q9: opção repetida', () => {
    const result = errorOf(
      MENU,
      burger({ options: [{ itemId: ID.medium }, { itemId: ID.cheddar }, { itemId: ID.cheddar }] }),
    );
    expect(result.error).toBe('option_duplicated');
  });

  it('Q10: opção esgotada', () => {
    const menu = menuWith((c) => {
      itemOf(c, ID.cheddar).soldOut = true;
    });
    const result = errorOf(
      menu,
      burger({ options: [{ itemId: ID.medium }, { itemId: ID.cheddar }] }),
    );
    expect(result.error).toBe('option_sold_out');
  });

  it('Q11: grupo com mínimo 1 sem escolha', () => {
    const result = errorOf(MENU, burger({ options: [{ itemId: ID.cheddar }] }));
    expect(result).toEqual({
      ok: false,
      error: 'option_group_min_not_met',
      details: { groupId: ID.doneGroup },
    });
  });

  it('Q12: duas opções num grupo com máximo 1', () => {
    const result = errorOf(MENU, burger({ options: [{ itemId: ID.rare }, { itemId: ID.medium }] }));
    expect(result.error).toBe('option_group_max_exceeded');
  });

  it('Q13: vários erros ao mesmo tempo, vale o primeiro da ordem', () => {
    const menu = menuWith((c) => {
      itemOf(c, ID.cheddar).soldOut = true;
    });
    // Variação inexistente e opção esgotada: a variação vem antes.
    const both = errorOf(
      menu,
      burger({ variantId: ID.missing, options: [{ itemId: ID.cheddar }] }),
    );
    expect(both.error).toBe('variant_not_found');
    // Opção repetida e esgotada: a repetição vem antes.
    const dup = errorOf(
      menu,
      burger({ options: [{ itemId: ID.cheddar }, { itemId: ID.cheddar }] }),
    );
    expect(dup.error).toBe('option_duplicated');
  });

  it('Q13a: produto esgotado com variação inexistente dá product_sold_out', () => {
    const menu = menuWith((c) => {
      productOf(c, ID.coke).soldOut = true;
    });
    expect(errorOf(menu, input({ variantId: ID.missing })).error).toBe('product_sold_out');
  });

  it('Q13b: opção inexistente e opção esgotada dão option_not_found', () => {
    const menu = menuWith((c) => {
      itemOf(c, ID.cheddar).soldOut = true;
    });
    const result = errorOf(
      menu,
      burger({
        options: [{ itemId: ID.medium }, { itemId: ID.cheddar }, { itemId: ID.missing }],
      }),
    );
    expect(result).toEqual({
      ok: false,
      error: 'option_not_found',
      details: { itemId: ID.missing },
    });
  });

  it('Q13c: grupos na ordem do produto, checados um a um', () => {
    const menu = menuWith((c) => {
      productOf(c, ID.xBacon).optionGroupIds = [ID.addonsGroup, ID.doneGroup];
    });
    const result = errorOf(
      menu,
      burger({
        options: [{ itemId: ID.cheddar }, { itemId: ID.egg }, { itemId: ID.burgerBacon }],
      }),
    );
    expect(result).toEqual({
      ok: false,
      error: 'option_group_max_exceeded',
      details: { groupId: ID.addonsGroup },
    });
  });

  it('Q15: opções saem na ordem dos grupos e do grupo', () => {
    const result = quoteItem(
      MENU,
      burger({ options: [{ itemId: ID.egg }, { itemId: ID.cheddar }, { itemId: ID.medium }] }),
    );
    if (!result.ok) throw new Error('esperava sucesso');
    expect(result.quote.options.map((option) => option.itemId)).toEqual([
      ID.medium,
      ID.cheddar,
      ID.egg,
    ]);
    expect(result.quote.label).toBeNull();
    expect(result.quote.summary).toBe('X-Bacon + Ao ponto, Cheddar, Ovo');
    expect(result.quote.unitPriceCents).toBe(3900);
  });

  it('Q16: o resultado válido passa no MenuQuote.parse', () => {
    const result = quoteItem(MENU, burger());
    if (!result.ok) throw new Error('esperava sucesso');
    expect(() => MenuQuote.parse(result.quote)).not.toThrow();
    expect(result.quote).toMatchObject({
      kind: 'variant',
      productId: ID.xBacon,
      sizeId: null,
      pricingRule: null,
      parts: [],
    });
  });

  it('Q17: option_not_found traz o itemId nos details', () => {
    const result = errorOf(MENU, burger({ options: [{ itemId: ID.missing }] }));
    expect(result.details).toEqual({ itemId: ID.missing });
  });
});

describe('quoteItem variant: combo e grade (013)', () => {
  const combo = (itemId: string, overrides: Partial<VariantItemInput> = {}) =>
    input({
      productId: ID.combo,
      variantId: ID.comboOnly,
      options: [{ itemId }],
      ...overrides,
    });

  it('combo com a Coca 350 ml, acréscimo 0', () => {
    const result = quoteItem(MENU, combo(ID.comboCan));
    expect(result).toMatchObject({
      ok: true,
      quote: {
        baseCents: 3800,
        optionsCents: 0,
        unitPriceCents: 3800,
        label: null,
        summary: 'Combo X-Burger + Coca-Cola 350 ml',
      },
    });
  });

  it('combo com a Coca 2 L, acréscimo de 800', () => {
    const result = quoteItem(MENU, combo(ID.combo2l, { quantity: 2 }));
    expect(result).toMatchObject({
      ok: true,
      quote: {
        baseCents: 3800,
        optionsCents: 800,
        unitPriceCents: 4600,
        totalCents: 9200,
        summary: 'Combo X-Burger + Coca-Cola 2 L',
        options: [{ itemId: ID.combo2l, groupId: ID.drinkGroup, parts: null, priceCents: 800 }],
      },
    });
  });

  it('combo sem escolher a bebida', () => {
    expect(errorOf(MENU, input({ productId: ID.combo, variantId: ID.comboOnly }))).toEqual({
      ok: false,
      error: 'option_group_min_not_met',
      details: { groupId: ID.drinkGroup },
    });
  });

  it('opção de combo esgotada', () => {
    const menu = menuWith((c) => {
      itemOf(c, ID.combo2l).soldOut = true;
    });
    expect(errorOf(menu, combo(ID.combo2l))).toEqual({
      ok: false,
      error: 'option_sold_out',
      details: { itemId: ID.combo2l },
    });
  });

  it('forma variant com um produto de grade dá variant_not_found', () => {
    const result = errorOf(MENU, input({ productId: ID.calabresa, variantId: ID.cokeCan }));
    expect(result).toEqual({
      ok: false,
      error: 'variant_not_found',
      details: { variantId: ID.cokeCan },
    });
  });
});
