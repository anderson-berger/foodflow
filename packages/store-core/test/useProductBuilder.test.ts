// O estado da escolha de um produto (spec 004, S1 a S3c).
import type { PublicProductCatalog } from '@foodflow/contracts';
import { ref } from 'vue';
import { describe, expect, it } from 'vitest';
import { useProductBuilder } from '../src/index.js';
import { DEMO_PRODUCT_CATALOG, PRODUCT_ID as ID } from '../testing/index.js';

const builderOf = (productId: string, catalog: PublicProductCatalog = DEMO_PRODUCT_CATALOG) =>
  useProductBuilder(ref(catalog), productId);

function withCanSoldOut(): PublicProductCatalog {
  const catalog = structuredClone(DEMO_PRODUCT_CATALOG);
  catalog.categories[0]!.products[0]!.variants[0]!.soldOut = true;
  return catalog;
}

describe('useProductBuilder', () => {
  it('S1: X-Bacon começa com a variação única e sem o Ponto, e a cotação ainda não vale', () => {
    const builder = builderOf(ID.xBacon);

    expect(builder.variantId.value).toBe(ID.xBaconOnly);
    expect(builder.options.value.size).toBe(0);
    expect(builder.result.value.ok).toBe(false);
    expect(builder.orderable.value).toBe(true);
  });

  it('S1: com a Lata esgotada, a Coca-Cola começa no 2 L', () => {
    expect(builderOf(ID.coke, withCanSoldOut()).variantId.value).toBe(ID.coke2l);
    expect(builderOf(ID.coke).variantId.value).toBe(ID.cokeCan);
  });

  it('sem variação disponível, a variação é vazia', () => {
    const catalog = withCanSoldOut();
    catalog.categories[0]!.products[0]!.variants[1]!.soldOut = true;
    const builder = builderOf(ID.coke, catalog);

    expect(builder.variantId.value).toBe('');
    expect(builder.orderable.value).toBe(false);
  });

  it('S2: "Ao ponto" depois de "Mal passado" deixa só "Ao ponto"', () => {
    const builder = builderOf(ID.xBacon);

    builder.toggleOption(ID.rare);
    builder.toggleOption(ID.medium);

    expect([...builder.options.value]).toEqual([ID.medium]);
    expect(builder.result.value.ok).toBe(true);
  });

  it('o grupo obrigatório se esvazia ao desligar a opção', () => {
    const builder = builderOf(ID.xBacon);
    builder.toggleOption(ID.rare);

    builder.toggleOption(ID.rare);

    expect(builder.options.value.size).toBe(0);
  });

  it('S3: Adicionais (0–2) com Cheddar e Ovo: o Bacon não entra', () => {
    const builder = builderOf(ID.xBacon);
    builder.toggleOption(ID.cheddar);
    builder.toggleOption(ID.egg);

    builder.toggleOption(ID.bacon);

    expect([...builder.options.value].sort()).toEqual([ID.cheddar, ID.egg].sort());
  });

  it('uma opção que não é do produto é ignorada', () => {
    const builder = builderOf(ID.coke);

    builder.toggleOption(ID.cheddar);

    expect(builder.options.value.size).toBe(0);
  });

  it('S3b: opção esgotada não liga, e variação esgotada não é escolhida', () => {
    const catalog = withCanSoldOut();
    catalog.optionGroups[2]!.items[0]!.soldOut = true; // Cheddar
    const xBacon = builderOf(ID.xBacon, catalog);
    xBacon.toggleOption(ID.cheddar);
    expect(xBacon.options.value.size).toBe(0);

    const coke = builderOf(ID.coke, catalog);
    coke.selectVariant(ID.cokeCan);
    expect(coke.variantId.value).toBe(ID.coke2l);
    coke.selectVariant('00000000-0000-7000-9000-999999999999');
    expect(coke.variantId.value).toBe(ID.coke2l);
  });

  it('selectVariant troca para uma variação disponível', () => {
    const builder = builderOf(ID.coke);

    builder.selectVariant(ID.coke2l);

    expect(builder.variantId.value).toBe(ID.coke2l);
    expect(builder.result.value.ok && builder.result.value.quote.unitPriceCents).toBe(1400);
  });

  it('S3c: o input sai na ordem do catálogo, e não na do toque', () => {
    const builder = builderOf(ID.xBacon);

    builder.toggleOption(ID.egg);
    builder.toggleOption(ID.cheddar);
    builder.toggleOption(ID.medium);

    expect(builder.input.value).toEqual({
      productId: ID.xBacon,
      variantId: ID.xBaconOnly,
      options: [{ itemId: ID.medium }, { itemId: ID.cheddar }, { itemId: ID.egg }],
      quantity: 1,
    });
  });

  it('pruneUnavailable: leva a variação e tira as opções que esgotaram ou sumiram', () => {
    const catalog = ref(structuredClone(DEMO_PRODUCT_CATALOG));
    const xBacon = useProductBuilder(catalog, ID.xBacon);
    xBacon.toggleOption(ID.medium);
    xBacon.toggleOption(ID.cheddar);
    xBacon.toggleOption(ID.egg);
    const coke = useProductBuilder(catalog, ID.coke);
    expect(coke.variantId.value).toBe(ID.cokeCan);

    const next = structuredClone(DEMO_PRODUCT_CATALOG);
    next.categories[0]!.products[0]!.variants[0]!.soldOut = true;
    next.optionGroups[2]!.items[0]!.soldOut = true; // Cheddar esgota
    next.optionGroups[2]!.items = next.optionGroups[2]!.items.filter((item) => item.id !== ID.egg); // Ovo some
    catalog.value = next;
    xBacon.pruneUnavailable();
    coke.pruneUnavailable();

    expect(coke.variantId.value).toBe(ID.coke2l);
    expect([...xBacon.options.value]).toEqual([ID.medium]);
  });

  it('Q11: setQuantity limita a 1..50 e a cotação multiplica', () => {
    const builder = builderOf(ID.coke);
    const unit = builder.result.value.ok && builder.result.value.quote.unitPriceCents;
    expect(builder.quantity.value).toBe(1);

    builder.setQuantity(2);
    expect(builder.input.value.quantity).toBe(2);
    expect(builder.result.value.ok && builder.result.value.quote.totalCents).toBe(Number(unit) * 2);

    builder.setQuantity(0);
    expect(builder.input.value.quantity).toBe(1);
    builder.setQuantity(51);
    expect(builder.input.value.quantity).toBe(50);
  });
});
