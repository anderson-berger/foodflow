// Critérios de aceite de leitura: Q14a–e e F1 (spec 004, seção 14.1; tarefa 004/T02).
import type { PublicProductCatalog } from '@foodflow/contracts';
import { describe, expect, it } from 'vitest';
import { findProduct, fromPriceCents, isOrderable } from '../src/index.js';
import { CATALOG, ID } from './fixture.js';

const catalogWith = (change: (catalog: PublicProductCatalog) => void) => {
  const catalog = structuredClone(CATALOG);
  change(catalog);
  return catalog;
};

const soldOut = (catalog: PublicProductCatalog, ...ids: string[]) => {
  for (const group of catalog.optionGroups) {
    for (const item of group.items) if (ids.includes(item.id)) item.soldOut = true;
  }
  for (const category of catalog.categories) {
    for (const product of category.products) {
      for (const variant of product.variants) if (ids.includes(variant.id)) variant.soldOut = true;
    }
  }
};

const coke = (catalog: PublicProductCatalog) => {
  const found = findProduct(catalog, ID.coke);
  if (!found) throw new Error('Coca-Cola não encontrada');
  return found;
};

describe('isOrderable', () => {
  it('Q14a: Pudim é pedível', () => {
    expect(isOrderable(CATALOG, ID.pudding)).toBe(true);
  });

  it('Q14b: Coca-Cola com as duas variações esgotadas não é', () => {
    const catalog = catalogWith((c) => soldOut(c, ID.cokeCan, ID.coke2l));
    expect(isOrderable(catalog, ID.coke)).toBe(false);
  });

  it('Q14c: X-Bacon com Mal passado e Ao ponto esgotados não é', () => {
    const catalog = catalogWith((c) => soldOut(c, ID.rare, ID.medium));
    expect(isOrderable(catalog, ID.xBacon)).toBe(false);
  });

  it('Q14d: X-Bacon com só o Bacon esgotado é (grupo não obrigatório)', () => {
    const catalog = catalogWith((c) => soldOut(c, ID.bacon));
    expect(isOrderable(catalog, ID.xBacon)).toBe(true);
  });

  it('Q14e: produto fora do catálogo não é', () => {
    expect(isOrderable(CATALOG, ID.missing)).toBe(false);
  });
});

describe('fromPriceCents', () => {
  it('F1: menor preço entre as variações disponíveis; null se todas esgotaram', () => {
    expect(fromPriceCents(coke(CATALOG))).toBe(600);
    const noCan = catalogWith((c) => soldOut(c, ID.cokeCan));
    expect(fromPriceCents(coke(noCan))).toBe(1400);
    const none = catalogWith((c) => soldOut(c, ID.cokeCan, ID.coke2l));
    expect(fromPriceCents(coke(none))).toBeNull();
  });
});
