// Adicionais do cardápio novo (spec 013, tarefa 7b): textos, filtro da C4 e formulários.
import type { MenuOptionGroup, MenuOptionItem, MenuSize, StaffMenu } from '@foodflow/contracts';
import { describe, expect, it } from 'vitest';
import {
  comboChoices,
  comboLabel,
  groupChanges,
  groupFormErrors,
  groupPlacesText,
  groupRuleText,
  groupsForCategory,
  itemChanges,
  itemFormErrors,
  optionPriceText,
  toCreateGroup,
  toCreateItem,
  toGroupForm,
  toItemForm,
} from '../modules/menu/option-form';

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const stamps = { createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' };

const item = (n: number, extra: Partial<MenuOptionItem> = {}): MenuOptionItem => ({
  id: id(n),
  groupId: id(1),
  name: `Opção ${n}`,
  priceCents: 500,
  prices: [],
  variantId: null,
  sort: n,
  active: true,
  availability: { soldOut: false } as MenuOptionItem['availability'],
  version: 3,
  ...stamps,
  ...extra,
});

const group = (extra: Partial<MenuOptionGroup> = {}): MenuOptionGroup => ({
  id: id(1),
  name: 'Extras',
  minSelect: 0,
  maxSelect: 3,
  gridId: null,
  allowPerPart: false,
  sort: 1,
  active: true,
  items: [item(10)],
  version: 2,
  ...stamps,
  ...extra,
});

const size = (n: number, active = true): MenuSize =>
  ({ id: id(n), name: `T${n}`, active }) as MenuSize;
const sizes = [size(20), size(21, false)];

describe('groupRuleText', () => {
  it('obrigatório de 1 a 1, de 1 a 3, e opcional', () => {
    expect(groupRuleText(1, 1)).toBe('Escolha até 1');
    expect(groupRuleText(1, 3)).toBe('Escolha de 1 a 3');
    expect(groupRuleText(0, 3)).toBe('Opcional, até 3');
    expect(groupRuleText(2, 2)).toBe('Escolha 2');
  });
});

describe('groupPlacesText', () => {
  const menu = {
    categories: [
      { id: id(50), name: 'Pizzas', optionGroupIds: [id(1)] },
      { id: id(51), name: 'Bebidas', optionGroupIds: [] },
    ],
    products: [
      { id: id(40), name: 'X-Burger', optionGroupIds: [id(1)] },
      { id: id(41), name: 'Água', optionGroupIds: [id(2)] },
    ],
  } as unknown as StaffMenu;

  it('lista categorias e produtos ligados', () => {
    expect(groupPlacesText(id(1), menu)).toBe('Categorias: Pizzas · Produtos: X-Burger');
    expect(groupPlacesText(id(2), menu)).toBe('Produtos: Água');
  });

  it('sem ligação', () => {
    expect(groupPlacesText(id(3), menu)).toBe('Não aparece em nenhum lugar ainda');
  });

  it('muitos nomes viram "e mais N"', () => {
    const many = {
      categories: ['A', 'B', 'C', 'D', 'E'].map((name, n) => ({
        id: id(60 + n),
        name,
        optionGroupIds: [id(1)],
      })),
      products: [],
    } as unknown as StaffMenu;
    expect(groupPlacesText(id(1), many)).toBe('Categorias: A, B, C e mais 2');
  });
});

describe('groupsForCategory (C4)', () => {
  const borda = group({ id: id(1), gridId: id(7) });
  const outraGrade = group({ id: id(2), gridId: id(8) });
  const extras = group({ id: id(3) });
  const combo = group({ id: id(4), items: [item(11, { name: null, variantId: id(90) })] });
  const all = [borda, outraGrade, extras, combo];

  it('categoria com grade: os da mesma grade e os sem grade sem combo', () => {
    expect(groupsForCategory(all, id(7)).map((g) => g.id)).toEqual([id(1), id(3)]);
  });

  it('categoria sem grade: os sem grade, combo inclusive', () => {
    expect(groupsForCategory(all, null).map((g) => g.id)).toEqual([id(3), id(4)]);
  });
});

describe('formulário do grupo', () => {
  it('novo: padrão sem grade; erros', () => {
    const form = toGroupForm();
    expect(form).toEqual({
      name: '',
      minSelect: 0,
      maxSelect: 1,
      gridId: '',
      allowPerPart: false,
    });
    expect(groupFormErrors(form).name).toBeDefined();
    expect(groupFormErrors({ ...form, name: 'Borda', minSelect: 3, maxSelect: 2 })).toEqual({
      maxSelect: 'Não pode ser menor que o mínimo',
    });
    expect(groupFormErrors({ ...form, name: 'Borda', maxSelect: '' as unknown as number })).toEqual(
      { maxSelect: 'De 1 a 20' },
    );
  });

  it('criar: grade e escolha por parte só juntas', () => {
    const base = { ...toGroupForm(), name: ' Borda ', allowPerPart: true };
    expect(toCreateGroup(base)).toEqual({
      name: 'Borda',
      minSelect: 0,
      maxSelect: 1,
      allowPerPart: false,
    });
    expect(toCreateGroup({ ...base, gridId: id(7) })).toEqual({
      name: 'Borda',
      minSelect: 0,
      maxSelect: 1,
      allowPerPart: true,
      gridId: id(7),
    });
  });

  it('alterar: só o que mudou; mínimo e máximo juntos; sem mudança, null', () => {
    const original = group();
    const same = toGroupForm(original);
    expect(groupChanges(original, same)).toBeNull();
    expect(groupChanges(original, { ...same, name: 'Mais' })).toEqual({
      version: 2,
      name: 'Mais',
    });
    expect(groupChanges(original, { ...same, maxSelect: 5 })).toEqual({
      version: 2,
      minSelect: 0,
      maxSelect: 5,
    });
  });

  it('escolha por parte só conta com grade', () => {
    const semGrade = group();
    expect(groupChanges(semGrade, { ...toGroupForm(semGrade), allowPerPart: true })).toBeNull();
    const comGrade = group({ gridId: id(7) });
    expect(groupChanges(comGrade, { ...toGroupForm(comGrade), allowPerPart: true })).toEqual({
      version: 2,
      allowPerPart: true,
    });
  });
});

describe('formulário da opção', () => {
  const comGrade = group({ gridId: id(7) });

  it('com grade: nome e um preço por tamanho, inativos inclusive', () => {
    const form = toItemForm(sizes);
    expect(form.cells).toEqual({ [id(20)]: '', [id(21)]: '' });
    expect(itemFormErrors(form, comGrade, sizes).name).toBeDefined();
    const filled = { ...form, name: ' Catupiry ', cells: { [id(20)]: '8,50', [id(21)]: '' } };
    expect(itemFormErrors(filled, comGrade, sizes)).toEqual({});
    expect(toCreateItem(filled, comGrade, sizes)).toEqual({
      name: 'Catupiry',
      prices: [{ sizeId: id(20), priceCents: 850 }],
    });
    expect(
      itemFormErrors({ ...filled, cells: { [id(20)]: 'x', [id(21)]: '' } }, comGrade, sizes),
    ).toEqual({ [id(20)]: 'Valor inválido' });
  });

  it('com grade: alterar manda todos os preços; sem mudança, null', () => {
    const original = item(10, {
      priceCents: null,
      prices: [{ sizeId: id(20), priceCents: 850 }],
    });
    const form = toItemForm(sizes, original);
    expect(form.cells[id(20)]).toBe('8,50');
    expect(itemChanges(original, comGrade, form, sizes)).toBeNull();
    expect(
      itemChanges(original, comGrade, { ...form, cells: { ...form.cells, [id(21)]: '9' } }, sizes),
    ).toEqual({
      version: 3,
      prices: [
        { sizeId: id(20), priceCents: 850 },
        { sizeId: id(21), priceCents: 900 },
      ],
    });
  });

  it('sem grade, adicional: nome e preço (zero vale)', () => {
    const semGrade = group();
    const form = toItemForm([]);
    expect(form.kind).toBe('addon');
    expect(itemFormErrors(form, semGrade, [])).toEqual({
      name: 'De 1 a 60 letras',
      price: 'Informe um valor, ou 0 se for incluso',
    });
    const filled = { ...form, name: 'Bacon', price: '0' };
    expect(itemFormErrors(filled, semGrade, [])).toEqual({});
    expect(toCreateItem(filled, semGrade, [])).toEqual({ name: 'Bacon', priceCents: 0 });
    const original = item(10, { priceCents: 500 });
    expect(itemChanges(original, semGrade, toItemForm([], original), [])).toBeNull();
    expect(
      itemChanges(original, semGrade, { ...toItemForm([], original), price: '6,5' }, []),
    ).toEqual({ version: 3, priceCents: 650 });
  });

  it('sem grade, combo: variação e acréscimo; na edição só o acréscimo', () => {
    const semGrade = group();
    const form = { ...toItemForm([]), kind: 'combo' as const, price: '0' };
    expect(itemFormErrors(form, semGrade, [])).toEqual({ variantId: 'Escolha o produto' });
    const filled = { ...form, variantId: id(90), price: '2' };
    expect(toCreateItem(filled, semGrade, [])).toEqual({ variantId: id(90), priceCents: 200 });

    const original = item(11, { name: null, variantId: id(90), priceCents: 200 });
    const edit = toItemForm([], original);
    expect(edit).toMatchObject({ kind: 'combo', variantId: id(90), price: '2,00' });
    expect(itemChanges(original, semGrade, edit, [])).toBeNull();
    // O nome digitado não conta: o combo não tem nome.
    expect(itemChanges(original, semGrade, { ...edit, name: 'x', price: '0' }, [])).toEqual({
      version: 3,
      priceCents: 0,
    });
  });
});

describe('rótulos do combo', () => {
  const products = [
    {
      id: id(40),
      name: 'Coca-Cola',
      variants: [{ id: id(90), name: 'Lata 350 ml' }],
    },
  ] as unknown as StaffMenu['products'];

  it('produto e variação', () => {
    expect(comboLabel(item(11, { name: null, variantId: id(90) }), products)).toBe(
      'Coca-Cola · Lata 350 ml',
    );
    expect(comboLabel(item(11, { name: null, variantId: id(91) }), products)).toBe(
      'Produto indisponível',
    );
  });

  it('acréscimo, incluso e adicional comum', () => {
    expect(optionPriceText(item(11, { variantId: id(90), priceCents: 200 }))).toBe('+ R$ 2,00');
    expect(optionPriceText(item(11, { variantId: id(90), priceCents: 0 }))).toBe('Incluso');
    expect(optionPriceText(item(12, { priceCents: 500 }))).toBe('R$ 5,00');
  });

  it('as escolhas: produtos ativos de categoria sem grade, com variações ativas', () => {
    const menu = {
      categories: [
        { id: id(50), gridId: null },
        { id: id(51), gridId: id(7) },
      ],
      products: [
        {
          id: id(40),
          name: 'Coca',
          categoryId: id(50),
          active: true,
          variants: [
            { id: id(90), name: 'Lata', active: true },
            { id: id(91), name: 'Litro', active: false },
          ],
        },
        { id: id(41), name: 'Pizza', categoryId: id(51), active: true, variants: [] },
        { id: id(42), name: 'Velho', categoryId: id(50), active: false, variants: [] },
      ],
    } as unknown as StaffMenu;
    expect(comboChoices(menu)).toEqual([
      { productId: id(40), productName: 'Coca', variants: [{ id: id(90), name: 'Lata' }] },
    ]);
  });
});
