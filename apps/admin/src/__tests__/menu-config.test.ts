// Configuração do cardápio novo (spec 013, tarefa 7a): mensagens, abas, formulários e contagens.
import type { MenuGrid, MenuSize, MenuTier, StaffMenu } from '@foodflow/contracts';
import { describe, expect, it } from 'vitest';
import {
  deleteIngredientText,
  productsInCategory,
  productsWithIngredient,
} from '../modules/menu/counts';
import { gridChanges, gridFormErrors, gridSummary, toGridForm } from '../modules/menu/grid-form';
import { sizeChanges, sizeFormErrors, toSizeForm, toSizeInput } from '../modules/menu/size-form';
import { TABS, tabFrom } from '../modules/menu/tabs';
import { tierChanges, tierFormErrors, tierPrices, toTierForm } from '../modules/menu/tier-form';
import { missingPricesMessage } from '../modules/menu/missing-prices';

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const stamps = { createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' };

const size = (n: number, extra: Partial<MenuSize> = {}): MenuSize => ({
  id: id(n),
  gridId: id(1),
  name: `Tamanho ${n}`,
  diameterCm: 30,
  slices: 8,
  maxParts: 2,
  sort: n,
  active: true,
  version: 1,
  ...stamps,
  ...extra,
});

const grid = (extra: Partial<MenuGrid> = {}): MenuGrid => ({
  id: id(1),
  name: 'Pizza',
  partLabel: 'sabor',
  partLabelPlural: 'sabores',
  pricingRule: 'highest',
  fractionOptionPricing: 'full',
  allowMixedCategories: true,
  sort: 1,
  sizes: [size(10, { name: 'Média' }), size(11, { name: 'Grande', maxParts: 3 })],
  version: 1,
  ...stamps,
  ...extra,
});

const tier = (extra: Partial<MenuTier> = {}): MenuTier => ({
  id: id(30),
  gridId: id(1),
  name: 'Tradicional',
  sort: 1,
  prices: [
    { sizeId: id(10), priceCents: 4000 },
    { sizeId: id(11), priceCents: 5000 },
  ],
  version: 1,
  ...stamps,
  ...extra,
});

const menu = {
  grids: [grid()],
  tiers: [tier()],
  products: [
    { id: id(40), name: 'Calabresa', categoryId: id(50), ingredientIds: [id(60), id(61)] },
    { id: id(41), name: 'Mussarela', categoryId: id(50), ingredientIds: [id(60)] },
    { id: id(42), name: 'Coca', categoryId: id(51), ingredientIds: [] },
  ],
  optionGroups: [
    {
      id: id(70),
      items: [
        { id: id(71), name: 'Catupiry' },
        { id: id(72), name: null },
      ],
    },
  ],
} as unknown as StaffMenu;

describe('missingPricesMessage', () => {
  const detail = (path: string, issue: string) => ({ path, issue });

  it('sizeId: lista os tamanhos que faltam na faixa ou opção', () => {
    expect(missingPricesMessage([detail('sizeId', id(10)), detail('sizeId', id(11))], menu)).toBe(
      'Preencha o preço de todos os tamanhos ativos. Falta: Média, Grande.',
    );
  });

  it('tierId, productId e itemId: o que falta preço ao ativar o tamanho', () => {
    const details = [
      detail('tierId', id(30)),
      detail('productId', id(40)),
      detail('itemId', id(71)),
    ];
    expect(missingPricesMessage(details, menu)).toBe(
      'Antes de ativar, preencha o preço deste tamanho em: Tradicional, Calabresa, Catupiry.',
    );
  });

  it('id desconhecido, nome nulo ou path desconhecido ficam de fora', () => {
    const details = [detail('tierId', id(99)), detail('itemId', id(72)), detail('x', id(40))];
    expect(missingPricesMessage(details, menu)).toBe('Preencha o preço de todos os tamanhos.');
  });
});

describe('tabFrom', () => {
  it('conhece as cinco abas, na ordem', () => {
    expect(TABS.map((tab) => tab.name)).toEqual([
      'categorias',
      'tamanhos',
      'faixas',
      'adicionais',
      'ingredientes',
    ]);
    expect(tabFrom('faixas')).toBe('faixas');
    expect(tabFrom('esgotado')).toBe('categorias');
  });

  it('valor ausente ou desconhecido cai em categorias', () => {
    expect(tabFrom(undefined)).toBe('categorias');
    expect(tabFrom('adicionais')).toBe('adicionais');
    expect(tabFrom('outra')).toBe('categorias');
  });
});

describe('gridSummary', () => {
  it('usa o maior máximo de partes dos ativos e a regra', () => {
    expect(gridSummary(grid())).toBe('Divide em até 3 sabores · cobra o maior');
  });

  it('ignora tamanho inativo e mostra a média', () => {
    const g = grid({
      pricingRule: 'average',
      sizes: [size(10), size(11, { maxParts: 4, active: false })],
    });
    expect(gridSummary(g)).toBe('Divide em até 2 sabores · cobra a média');
  });

  it('sem divisão, ou sem tamanho', () => {
    expect(gridSummary(grid({ sizes: [size(10, { maxParts: 1 })] }))).toBe(
      'Não divide · cobra o maior',
    );
    expect(gridSummary(grid({ sizes: [] }))).toBe('Não divide · cobra o maior');
  });
});

describe('formulário da grade', () => {
  it('uma grade nova começa como pizza e só pede o nome', () => {
    expect(gridFormErrors(toGridForm())).toEqual({ name: 'De 1 a 40 letras' });
    expect(gridFormErrors({ ...toGridForm(), name: 'Pizza' })).toEqual({});
  });

  it('as partes têm até 20 letras', () => {
    const errors = gridFormErrors({
      ...toGridForm(),
      name: 'P',
      partLabel: '',
      partLabelPlural: 'x'.repeat(21),
    });
    expect(Object.keys(errors).sort()).toEqual(['partLabel', 'partLabelPlural']);
  });

  it('gridChanges devolve só o que mudou, ou null', () => {
    const original = grid();
    expect(gridChanges(original, toGridForm(original))).toBeNull();
    expect(
      gridChanges(original, { ...toGridForm(original), pricingRule: 'average', name: ' Pizza ' }),
    ).toEqual({ version: 1, pricingRule: 'average' });
  });
});

describe('formulário do tamanho', () => {
  it('diâmetro e fatias vazios vão como null', () => {
    expect(toSizeInput({ ...toSizeForm(), name: ' P ' })).toEqual({
      name: 'P',
      diameterCm: null,
      slices: null,
      maxParts: 2,
    });
  });

  it('valida nome, diâmetro e fatias', () => {
    const errors = sizeFormErrors({ name: '', diameterCm: '5', slices: '30', maxParts: 1 });
    expect(Object.keys(errors).sort()).toEqual(['diameterCm', 'name', 'slices']);
    expect(sizeFormErrors({ ...toSizeForm(), name: 'P' })).toEqual({});
  });

  it('sizeChanges devolve só o que mudou, ou null', () => {
    const original = size(10);
    expect(sizeChanges(original, toSizeForm(original))).toBeNull();
    expect(sizeChanges(original, { ...toSizeForm(original), slices: '', maxParts: 4 })).toEqual({
      version: 1,
      slices: null,
      maxParts: 4,
    });
  });
});

describe('formulário da faixa', () => {
  const sizes = [size(10), size(11, { active: false })];

  it('a faixa nova começa vazia, uma célula por tamanho', () => {
    expect(toTierForm(sizes)).toEqual({ name: '', cells: { [id(10)]: '', [id(11)]: '' } });
  });

  it('a célula vazia fica de fora dos preços; a inválida é erro', () => {
    const form = { name: 'T', cells: { [id(10)]: '40,5', [id(11)]: '' } };
    expect(tierPrices(form, sizes)).toEqual([{ sizeId: id(10), priceCents: 4050 }]);
    expect(tierFormErrors(form, sizes)).toEqual({});
    expect(tierFormErrors({ name: '', cells: { [id(10)]: 'abc', [id(11)]: '' } }, sizes)).toEqual({
      name: 'De 1 a 40 letras',
      [id(10)]: 'Valor inválido',
    });
  });

  it('tierChanges manda o nome e os preços só quando mudam', () => {
    const original = tier();
    const base = toTierForm(
      original.prices.map((p) => size(p.sizeId === id(10) ? 10 : 11)),
      original,
    );
    const both = [size(10), size(11)];
    expect(tierChanges(original, toTierForm(both, original), both)).toBeNull();
    expect(base.name).toBe('Tradicional');
    const edited = toTierForm(both, original);
    edited.cells[id(11)] = '55';
    expect(tierChanges(original, edited, both)).toEqual({
      version: 1,
      prices: [
        { sizeId: id(10), priceCents: 4000 },
        { sizeId: id(11), priceCents: 5500 },
      ],
    });
    expect(tierChanges(original, { ...toTierForm(both, original), name: 'Premium' }, both)).toEqual(
      {
        version: 1,
        name: 'Premium',
      },
    );
  });
});

describe('contagens', () => {
  it('produtos por categoria', () => {
    expect(productsInCategory(menu.products, id(50))).toBe(2);
    expect(productsInCategory(menu.products, id(99))).toBe(0);
  });

  it('uso do ingrediente e o texto da exclusão', () => {
    expect(productsWithIngredient(menu.products, id(60))).toBe(2);
    expect(productsWithIngredient(menu.products, id(61))).toBe(1);
    expect(deleteIngredientText('Tomate', 0)).toBe('Excluir "Tomate"?');
    expect(deleteIngredientText('Tomate', 1)).toBe(
      'Excluir "Tomate"? Ele é usado em 1 produto e sai deles.',
    );
    expect(deleteIngredientText('Tomate', 2)).toContain('2 produtos');
  });
});
