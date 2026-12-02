// Critérios de aceite do cálculo: Q1–Q17 (spec 004, seção 14.1; tarefa 004/T02).
import {
  ProductQuote,
  type ProductItemInput,
  type PublicProductCatalog,
} from '@foodflow/contracts';
import { describe, expect, it } from 'vitest';
import { findProduct, quoteProduct } from '../src/index.js';
import { CATALOG, ID } from './fixture.js';

const input = (overrides: Partial<ProductItemInput> = {}): ProductItemInput => ({
  productId: ID.coke,
  variantId: ID.coke2l,
  options: [],
  quantity: 1,
  ...overrides,
});

const burger = (overrides: Partial<ProductItemInput> = {}): ProductItemInput =>
  input({
    productId: ID.xBacon,
    variantId: ID.xBaconOnly,
    options: [{ itemId: ID.medium }],
    ...overrides,
  });

const catalogWith = (change: (catalog: PublicProductCatalog) => void) => {
  const catalog = structuredClone(CATALOG);
  change(catalog);
  return catalog;
};

const productOf = (catalog: PublicProductCatalog, id: string) => {
  const found = findProduct(catalog, id);
  if (!found) throw new Error('produto do fixture não encontrado');
  return found;
};

const itemOf = (catalog: PublicProductCatalog, id: string) => {
  const found = catalog.optionGroups.flatMap((group) => group.items).find((item) => item.id === id);
  if (!found) throw new Error('opção do fixture não encontrada');
  return found;
};

const errorOf = (catalog: PublicProductCatalog, item: ProductItemInput) => {
  const result = quoteProduct(catalog, item);
  if (result.ok) throw new Error('esperava erro');
  return result;
};

describe('quoteProduct', () => {
  it('Q1: Coca-Cola 2 L sem opções', () => {
    const result = quoteProduct(CATALOG, input());
    expect(result).toMatchObject({
      ok: true,
      quote: { unitPriceCents: 1400, variantName: '2 L', summary: 'Coca-Cola · 2 L' },
    });
  });

  it('Q2: Pudim (variação única) + Chocolate', () => {
    const result = quoteProduct(
      CATALOG,
      input({
        productId: ID.pudding,
        variantId: ID.puddingSlice,
        options: [{ itemId: ID.chocolate }],
      }),
    );
    expect(result).toMatchObject({
      ok: true,
      quote: { unitPriceCents: 1400, variantName: null, summary: 'Pudim + Chocolate' },
    });
  });

  it('Q3: quantity 3 multiplica o unitário', () => {
    const result = quoteProduct(CATALOG, input({ quantity: 3 }));
    expect(result).toMatchObject({ ok: true, quote: { unitPriceCents: 1400, totalCents: 4200 } });
  });

  it('Q4: produto inexistente', () => {
    expect(errorOf(CATALOG, input({ productId: ID.missing })).error).toBe('product_not_found');
  });

  it('Q5: produto esgotado', () => {
    const catalog = catalogWith((c) => {
      productOf(c, ID.coke).soldOut = true;
    });
    expect(errorOf(catalog, input()).error).toBe('product_sold_out');
  });

  it('Q6: variação de outro produto', () => {
    expect(errorOf(CATALOG, input({ variantId: ID.puddingSlice })).error).toBe('variant_not_found');
  });

  it('Q7: variação esgotada', () => {
    const catalog = catalogWith((c) => {
      const found = productOf(c, ID.coke).variants.find((v) => v.id === ID.coke2l);
      if (found) found.soldOut = true;
    });
    expect(errorOf(catalog, input()).error).toBe('variant_sold_out');
  });

  it('Q8: opção de um grupo não ligado ao produto', () => {
    expect(errorOf(CATALOG, burger({ options: [{ itemId: ID.chocolate }] })).error).toBe(
      'option_not_found',
    );
  });

  it('Q9: opção repetida', () => {
    const result = errorOf(
      CATALOG,
      burger({ options: [{ itemId: ID.medium }, { itemId: ID.cheddar }, { itemId: ID.cheddar }] }),
    );
    expect(result.error).toBe('option_duplicated');
  });

  it('Q10: opção esgotada', () => {
    const catalog = catalogWith((c) => {
      itemOf(c, ID.cheddar).soldOut = true;
    });
    const result = errorOf(
      catalog,
      burger({ options: [{ itemId: ID.medium }, { itemId: ID.cheddar }] }),
    );
    expect(result.error).toBe('option_sold_out');
  });

  it('Q11: grupo com mínimo 1 sem escolha', () => {
    const result = errorOf(CATALOG, burger({ options: [{ itemId: ID.cheddar }] }));
    expect(result).toEqual({
      ok: false,
      error: 'option_group_min_not_met',
      details: { groupId: ID.doneGroup },
    });
  });

  it('Q12: duas opções num grupo com máximo 1', () => {
    const result = errorOf(
      CATALOG,
      burger({ options: [{ itemId: ID.rare }, { itemId: ID.medium }] }),
    );
    expect(result.error).toBe('option_group_max_exceeded');
  });

  it('Q13: vários erros ao mesmo tempo, vale o primeiro da ordem 7.1', () => {
    const catalog = catalogWith((c) => {
      itemOf(c, ID.cheddar).soldOut = true;
    });
    // Variação inexistente e opção esgotada: a variação vem antes.
    const both = errorOf(
      catalog,
      burger({ variantId: ID.missing, options: [{ itemId: ID.cheddar }] }),
    );
    expect(both.error).toBe('variant_not_found');
    // Opção repetida e esgotada: a repetição vem antes.
    const dup = errorOf(
      catalog,
      burger({ options: [{ itemId: ID.cheddar }, { itemId: ID.cheddar }] }),
    );
    expect(dup.error).toBe('option_duplicated');
  });

  it('Q13a: produto esgotado com variação inexistente dá product_sold_out', () => {
    const catalog = catalogWith((c) => {
      productOf(c, ID.coke).soldOut = true;
    });
    expect(errorOf(catalog, input({ variantId: ID.missing })).error).toBe('product_sold_out');
  });

  it('Q13b: opção inexistente e opção esgotada dão option_not_found', () => {
    const catalog = catalogWith((c) => {
      itemOf(c, ID.cheddar).soldOut = true;
    });
    const result = errorOf(
      catalog,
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
    const catalog = catalogWith((c) => {
      productOf(c, ID.xBacon).optionGroupIds = [ID.extrasGroup, ID.doneGroup];
    });
    const result = errorOf(
      catalog,
      burger({
        options: [{ itemId: ID.cheddar }, { itemId: ID.egg }, { itemId: ID.bacon }],
      }),
    );
    expect(result).toEqual({
      ok: false,
      error: 'option_group_max_exceeded',
      details: { groupId: ID.extrasGroup },
    });
  });

  it('Q15: opções saem na ordem dos grupos e do grupo', () => {
    const result = quoteProduct(
      CATALOG,
      burger({ options: [{ itemId: ID.egg }, { itemId: ID.cheddar }, { itemId: ID.medium }] }),
    );
    if (!result.ok) throw new Error('esperava sucesso');
    expect(result.quote.options.map((option) => option.itemId)).toEqual([
      ID.medium,
      ID.cheddar,
      ID.egg,
    ]);
    expect(result.quote.variantName).toBeNull();
    expect(result.quote.summary).toBe('X-Bacon + Ao ponto, Cheddar, Ovo');
    expect(result.quote.unitPriceCents).toBe(3900);
  });

  it('Q16: o resultado válido passa no ProductQuote.parse', () => {
    const result = quoteProduct(CATALOG, burger());
    if (!result.ok) throw new Error('esperava sucesso');
    expect(() => ProductQuote.parse(result.quote)).not.toThrow();
  });

  it('Q17: option_not_found traz o itemId nos details', () => {
    const result = errorOf(CATALOG, burger({ options: [{ itemId: ID.missing }] }));
    expect(result.details).toEqual({ itemId: ID.missing });
  });
});
