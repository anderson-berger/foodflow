// O estado da escolha de um produto sem grade (spec 013, 4.5 e 4.6). Traduz os casos do
// useProductBuilder.test.ts e soma o combo.
import type { PublicMenu } from '@foodflow/contracts';
import { describe, expect, it } from 'vitest';
import { ref } from 'vue';
import { useVariantBuilder } from '../src/index.js';
import { DEMO_MENU, MENU_ID as ID } from '../testing/index.js';

const builderOf = (productId: string, menu: PublicMenu = DEMO_MENU) =>
  useVariantBuilder(ref(menu), productId);

const productIn = (menu: PublicMenu, id: string) =>
  menu.categories.flatMap((c) => c.products).find((p) => p.id === id)!;

function withCanSoldOut(): PublicMenu {
  const menu = structuredClone(DEMO_MENU);
  productIn(menu, ID.coca).variants[0]!.soldOut = true;
  return menu;
}

const unitOf = (builder: ReturnType<typeof builderOf>) => {
  const result = builder.result.value;
  if (!result.ok) throw new Error(result.error);
  return result.quote.unitPriceCents;
};

describe('useVariantBuilder', () => {
  it('X-Bacon começa com a variação única e sem o Ponto, e a cotação ainda não vale', () => {
    const builder = builderOf(ID.xBacon);

    expect(builder.variantId.value).toBe(ID.xBaconUnico);
    expect(builder.options.value.size).toBe(0);
    expect(builder.result.value.ok).toBe(false);
    expect(builder.orderable.value).toBe(true);
  });

  it('com a Lata esgotada, a Coca-Cola começa no 2 L', () => {
    expect(builderOf(ID.coca, withCanSoldOut()).variantId.value).toBe(ID.coca2l);
    expect(builderOf(ID.coca).variantId.value).toBe(ID.cocaLata);
  });

  it('sem variação disponível, a variação é vazia', () => {
    const menu = withCanSoldOut();
    productIn(menu, ID.coca).variants[1]!.soldOut = true;
    const builder = builderOf(ID.coca, menu);

    expect(builder.variantId.value).toBe('');
    expect(builder.orderable.value).toBe(false);
  });

  it('"Ao ponto" depois de "Mal passado" deixa só "Ao ponto"', () => {
    const builder = builderOf(ID.xBacon);

    builder.toggleOption(ID.malPassado);
    builder.toggleOption(ID.aoPonto);

    expect([...builder.options.value]).toEqual([ID.aoPonto]);
    expect(builder.result.value.ok).toBe(true);
  });

  it('o grupo obrigatório se esvazia ao desligar a opção', () => {
    const builder = builderOf(ID.xBacon);
    builder.toggleOption(ID.malPassado);

    builder.toggleOption(ID.malPassado);

    expect(builder.options.value.size).toBe(0);
  });

  it('Adicionais (0 a 2) com Cheddar e Ovo: o terceiro não entra', () => {
    const menu = structuredClone(DEMO_MENU);
    menu.optionGroups[3]!.items.push({ ...menu.optionGroups[3]!.items[0]!, id: ID.missing });
    const builder = builderOf(ID.xBacon, menu);
    builder.toggleOption(ID.cheddar);
    builder.toggleOption(ID.ovo);

    builder.toggleOption(ID.missing);

    expect([...builder.options.value].sort()).toEqual([ID.cheddar, ID.ovo].sort());
  });

  it('uma opção que não é do produto é ignorada', () => {
    const builder = builderOf(ID.coca);

    builder.toggleOption(ID.cheddar);

    expect(builder.options.value.size).toBe(0);
  });

  it('opção esgotada não liga, e variação esgotada não é escolhida', () => {
    const menu = withCanSoldOut();
    menu.optionGroups[3]!.items[0]!.soldOut = true; // Cheddar
    const xBacon = builderOf(ID.xBacon, menu);
    xBacon.toggleOption(ID.cheddar);
    expect(xBacon.options.value.size).toBe(0);

    const coca = builderOf(ID.coca, menu);
    coca.selectVariant(ID.cocaLata);
    expect(coca.variantId.value).toBe(ID.coca2l);
    coca.selectVariant('00000000-0000-7000-a000-999999999999');
    expect(coca.variantId.value).toBe(ID.coca2l);
  });

  it('selectVariant troca para uma variação disponível', () => {
    const builder = builderOf(ID.coca);

    builder.selectVariant(ID.coca2l);

    expect(builder.variantId.value).toBe(ID.coca2l);
    expect(unitOf(builder)).toBe(1400);
  });

  it('o input sai na ordem dos grupos, e não na do toque', () => {
    const builder = builderOf(ID.xBacon);

    builder.toggleOption(ID.ovo);
    builder.toggleOption(ID.cheddar);
    builder.toggleOption(ID.aoPonto);

    expect(builder.input.value).toEqual({
      kind: 'variant',
      productId: ID.xBacon,
      variantId: ID.xBaconUnico,
      options: [{ itemId: ID.aoPonto }, { itemId: ID.cheddar }, { itemId: ID.ovo }],
      quantity: 1,
    });
  });

  it('prune: leva a variação e tira as opções que esgotaram ou sumiram', () => {
    const menu = ref(structuredClone(DEMO_MENU));
    const xBacon = useVariantBuilder(menu, ID.xBacon);
    xBacon.toggleOption(ID.aoPonto);
    xBacon.toggleOption(ID.cheddar);
    xBacon.toggleOption(ID.ovo);
    const coca = useVariantBuilder(menu, ID.coca);
    expect(coca.variantId.value).toBe(ID.cocaLata);

    const next = structuredClone(DEMO_MENU);
    productIn(next, ID.coca).variants[0]!.soldOut = true;
    next.optionGroups[3]!.items[0]!.soldOut = true; // Cheddar esgota
    next.optionGroups[3]!.items = next.optionGroups[3]!.items.filter((item) => item.id !== ID.ovo); // Ovo some
    menu.value = next;
    xBacon.prune();
    coca.prune();

    expect(coca.variantId.value).toBe(ID.coca2l);
    expect([...xBacon.options.value]).toEqual([ID.aoPonto]);
  });

  it('setQuantity limita a 1..50 e a cotação multiplica', () => {
    const builder = builderOf(ID.coca);
    const unit = unitOf(builder);
    expect(builder.quantity.value).toBe(1);

    builder.setQuantity(2);
    expect(builder.input.value.quantity).toBe(2);
    expect(builder.result.value.ok && builder.result.value.quote.totalCents).toBe(unit * 2);

    builder.setQuantity(0);
    expect(builder.input.value.quantity).toBe(1);
    builder.setQuantity(51);
    expect(builder.input.value.quantity).toBe(50);
  });
});

describe('useVariantBuilder: combo', () => {
  it('escolher a bebida soma o acréscimo', () => {
    const builder = builderOf(ID.combo);

    builder.toggleOption(ID.comboLata);
    expect(unitOf(builder)).toBe(3800);

    builder.toggleOption(ID.combo2l);
    expect([...builder.options.value]).toEqual([ID.combo2l]);
    expect(unitOf(builder)).toBe(4600);
    expect(builder.result.value.ok && builder.result.value.quote.summary).toBe(
      'Combo X-Burger + Coca-Cola 2 L',
    );
  });

  it('sem escolher a bebida, a cotação ainda não vale', () => {
    const builder = builderOf(ID.combo);

    expect(builder.result.value).toMatchObject({ ok: false, error: 'option_group_min_not_met' });
  });

  it('uma opção de combo esgotada não pode ser escolhida', () => {
    const menu = structuredClone(DEMO_MENU);
    menu.optionGroups[4]!.items[1]!.soldOut = true; // Coca-Cola 2 L
    const builder = builderOf(ID.combo, menu);

    builder.toggleOption(ID.combo2l);
    expect(builder.options.value.size).toBe(0);

    builder.toggleOption(ID.comboLata);
    expect([...builder.options.value]).toEqual([ID.comboLata]);
  });

  it('um combo sem nenhuma bebida disponível não é pedível', () => {
    const menu = structuredClone(DEMO_MENU);
    menu.optionGroups[4]!.items.forEach((item) => (item.soldOut = true));

    expect(builderOf(ID.combo, menu).orderable.value).toBe(false);
  });
});
