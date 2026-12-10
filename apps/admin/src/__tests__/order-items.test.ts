// Itens do pedido por extenso (spec 006, 11.2).
import { describe, expect, it } from 'vitest';
import { itemLines } from '../modules/orders/order-items';
import type { StaffOrder } from '@foodflow/contracts';
import { staffPizzaItem, staffProductItem } from './fixtures';

type MenuItem = Extract<StaffOrder['items'][number], { kind: 'item' }>;

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const fraction = (position: number, flavorName: string, label: string) => ({
  position,
  flavorId: id(position + 1),
  flavorName,
  label,
});
const option = (name: string, fractions: number[] | null) => ({
  itemId: id(50),
  name,
  groupId: id(60),
  fractions,
  priceCents: 500,
});
const pizza = (
  fractions: ReturnType<typeof fraction>[],
  options: ReturnType<typeof option>[],
  overrides = {},
) => {
  const base = staffPizzaItem();
  return staffPizzaItem({ quote: { ...base.quote, fractions, options }, ...overrides });
};

describe('itemLines', () => {
  it('A1: pizza meio a meio com adicional numa metade, borda inteira e observação', () => {
    const item = pizza(
      [fraction(1, 'Atum', '1/2'), fraction(0, 'Calabresa', '1/2')],
      [option('Bacon', [0]), option('Borda de catupiry', null)],
      { quantity: 2, totalCents: 12980, notes: 'Sem cebola' },
    );
    expect(itemLines(item)).toEqual({
      title: '2× Pizza Grande',
      lines: [
        '1/2 Calabresa',
        '1/2 Atum',
        '+ Bacon (1/2 Calabresa)',
        '+ Borda de catupiry',
        'Obs.: Sem cebola',
      ],
      totalCents: 12980,
    });
  });

  it('A2: um sabor é "(inteira)"; adicional em dois terços lista as duas frações', () => {
    expect(itemLines(pizza([fraction(0, 'Calabresa', '1/1')], [])).lines).toEqual([
      'Calabresa (inteira)',
    ]);
    const thirds = pizza(
      [fraction(0, 'Calabresa', '1/3'), fraction(1, 'Atum', '1/3'), fraction(2, 'Frango', '1/3')],
      [option('Bacon', [0, 1])],
    );
    expect(itemLines(thirds).lines).toContain('+ Bacon (1/3 Calabresa, 1/3 Atum)');
  });

  it('A3: produto com variação e adicionais; sem variação', () => {
    const base = staffProductItem();
    const withOptions = staffProductItem({
      quote: {
        ...base.quote,
        productName: 'X-Bacon',
        variantName: 'Duplo',
        options: [{ itemId: id(70), name: 'Cheddar', groupId: id(71), priceCents: 300 }],
      },
    });
    expect(itemLines(withOptions)).toMatchObject({
      title: '1× X-Bacon · Duplo',
      lines: ['+ Cheddar'],
    });
    const plain = staffProductItem({ quote: { ...base.quote, variantName: null } });
    expect(itemLines(plain)).toMatchObject({ title: '1× Coca-Cola', lines: [] });
  });

  it('A4: item novo de grade, meio a meio com adicional numa parte', () => {
    const item: MenuItem = {
      kind: 'item',
      position: 0,
      quantity: 2,
      name: '1/2 Calabresa · 1/2 Atum',
      sizeName: 'Grande',
      unitPriceCents: 6390,
      totalCents: 12780,
      notes: 'Sem cebola',
      quote: {
        kind: 'sized',
        productId: null,
        productName: null,
        sizeId: id(1),
        variantId: null,
        label: 'Grande',
        pricingRule: 'highest',
        parts: [
          { position: 1, productId: id(3), productName: 'Atum', label: '1/2' },
          { position: 0, productId: id(2), productName: 'Calabresa', label: '1/2' },
        ],
        options: [
          { itemId: id(50), name: 'Bacon', groupId: id(60), parts: [0], priceCents: 600 },
          {
            itemId: id(51),
            name: 'Borda de catupiry',
            groupId: id(61),
            parts: null,
            priceCents: 0,
          },
        ],
        baseCents: 5790,
        optionsCents: 600,
        unitPriceCents: 6390,
        totalCents: 12780,
        summary: '1/2 Calabresa · 1/2 Atum',
      },
    };
    expect(itemLines(item)).toEqual({
      title: '2× Grande',
      lines: [
        '1/2 Calabresa',
        '1/2 Atum',
        '+ Bacon (1/2 Calabresa)',
        '+ Borda de catupiry',
        'Obs.: Sem cebola',
      ],
      totalCents: 12780,
    });
    const whole = { ...item, quote: { ...item.quote, parts: [item.quote.parts[1]!], options: [] } };
    expect(itemLines(whole).lines).toEqual(['Calabresa (inteira)', 'Obs.: Sem cebola']);
  });

  it('A5: item novo de variação, com adicional e sem rótulo', () => {
    const item: MenuItem = {
      kind: 'item',
      position: 0,
      quantity: 1,
      name: 'Coca-Cola · 2 L',
      sizeName: '2 L',
      unitPriceCents: 1700,
      totalCents: 1700,
      notes: null,
      quote: {
        kind: 'variant',
        productId: id(4),
        productName: 'Coca-Cola',
        sizeId: null,
        variantId: id(5),
        label: '2 L',
        pricingRule: null,
        parts: [],
        options: [
          { itemId: id(70), name: 'Gelo e limão', groupId: id(71), parts: null, priceCents: 300 },
        ],
        baseCents: 1400,
        optionsCents: 300,
        unitPriceCents: 1700,
        totalCents: 1700,
        summary: 'Coca-Cola · 2 L + Gelo e limão',
      },
    };
    expect(itemLines(item)).toEqual({
      title: '1× Coca-Cola · 2 L',
      lines: ['+ Gelo e limão'],
      totalCents: 1700,
    });
    const single = {
      ...item,
      sizeName: null,
      quote: { ...item.quote, productName: 'Pudim', label: null, options: [], summary: 'Pudim' },
    };
    expect(itemLines(single)).toMatchObject({ title: '1× Pudim', lines: [] });
  });
});
