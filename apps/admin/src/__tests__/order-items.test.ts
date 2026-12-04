// Itens do pedido por extenso (spec 006, 11.2).
import { describe, expect, it } from 'vitest';
import { itemLines } from '../modules/orders/order-items';
import { staffPizzaItem, staffProductItem } from './fixtures';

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
});
