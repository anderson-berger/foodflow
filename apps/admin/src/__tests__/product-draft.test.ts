// @vitest-environment happy-dom
// O rascunho do produto novo (spec 017, decisão 192): guardar, ler e conferir contra o cardápio.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearDraft,
  continueLabel,
  draftKey,
  readDraft,
  restoreDraft,
  writeDraft,
  type ProductDraft,
} from '../modules/menu/product-draft';
import { emptyForm, toProductForm, type ProductFormValues } from '../modules/menu/product-form';
import { category, id, optionGroup, staffMenu } from './menu-fixtures';

const SALGADAS = id(21);
const BEBIDAS = id(23);
const key = draftKey('tenant-1', 'account-1')!;

const draftOf = (values: ProductFormValues): ProductDraft => ({
  v: 1,
  savedAt: '2026-12-12T10:00:00.000Z',
  values,
  hadPhoto: false,
});

beforeEach(() => localStorage.clear());

describe('guardar e ler', () => {
  it('a chave leva o restaurante e a conta; sem um dos dois, não há chave', () => {
    expect(key).toBe('ff.admin.product-draft.v1:tenant-1:account-1');
    expect(draftKey('tenant-1', undefined)).toBeNull();
    expect(draftKey(null, 'account-1')).toBeNull();
  });

  it('grava e lê; outra conta não lê', () => {
    const values = { ...toProductForm(staffMenu(), undefined, BEBIDAS), name: 'Coca' };
    writeDraft(key, values, true);

    expect(readDraft(key)).toMatchObject({ v: 1, hadPhoto: true, values: { name: 'Coca' } });
    expect(readDraft(draftKey('tenant-1', 'account-2'))).toBeNull();
    expect(readDraft(draftKey('tenant-2', 'account-1'))).toBeNull();
  });

  it('JSON inválido, versão 2 e forma errada viram "sem rascunho" e apagam a chave', () => {
    localStorage.setItem(key, '{nao e json');
    expect(readDraft(key)).toBeNull();
    expect(localStorage.getItem(key)).toBeNull();

    localStorage.setItem(key, JSON.stringify({ ...draftOf(emptyForm()), v: 2 }));
    expect(readDraft(key)).toBeNull();
    expect(localStorage.getItem(key)).toBeNull();

    localStorage.setItem(key, JSON.stringify({ ...draftOf(emptyForm()), values: { name: 1 } }));
    expect(readDraft(key)).toBeNull();
    expect(localStorage.getItem(key)).toBeNull();
  });

  it('clearDraft apaga', () => {
    writeDraft(key, emptyForm(), false);
    clearDraft(key);
    expect(localStorage.getItem(key)).toBeNull();
  });

  it('localStorage que lança erro: nada quebra', () => {
    const boom = () => {
      throw new Error('cota');
    };
    vi.stubGlobal('localStorage', { getItem: boom, setItem: boom, removeItem: boom });
    try {
      expect(() => writeDraft(key, emptyForm(), false)).not.toThrow();
      expect(readDraft(key)).toBeNull();
      expect(() => clearDraft(key)).not.toThrow();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('o rótulo do botão', () => {
  it('com nome, "Continuar: nome"; sem nome, "Continuar produto"; nome longo é cortado', () => {
    expect(continueLabel(draftOf({ ...emptyForm(), name: 'Calabresa' }))).toBe(
      'Continuar: Calabresa',
    );
    expect(continueLabel(draftOf({ ...emptyForm(), name: '  ' }))).toBe('Continuar produto');
    expect(continueLabel(draftOf({ ...emptyForm(), name: 'A'.repeat(30) }))).toBe(
      `Continuar: ${'A'.repeat(24)}…`,
    );
  });
});

describe('restoreDraft', () => {
  const salgada = () => ({
    ...toProductForm(staffMenu(), undefined, SALGADAS),
    name: 'Calabresa',
    tierId: id(30),
    ingredientIds: [id(40)],
    optionGroupIds: [id(50)],
  });

  it('nada mudou: os mesmos valores e changed false', () => {
    const { values, changed } = restoreDraft(staffMenu(), draftOf(salgada()));
    expect(changed).toBe(false);
    expect(values).toEqual(salgada());
  });

  it('categoria desativada vira a padrão, com o preço recomeçado', () => {
    const menu = staffMenu({
      categories: staffMenu().categories.map((c) =>
        c.id === BEBIDAS ? category(23, { name: 'Bebidas', active: false }) : c,
      ),
    });
    const values = { ...toProductForm(staffMenu(), undefined, BEBIDAS), name: 'Coca' };
    values.variants[0]!.price = '6';
    const restored = restoreDraft(menu, draftOf(values));

    expect(restored.changed).toBe(true);
    expect(restored.values.categoryId).toBe(SALGADAS);
    expect(restored.values.name).toBe('Coca');
    expect(restored.values.variants).toEqual([]);
    expect(Object.keys(restored.values.cells)).toEqual([id(10), id(11), id(12)]);
  });

  it('faixa que sumiu vira vazia', () => {
    const menu = staffMenu({ tiers: staffMenu().tiers.filter((t) => t.id !== id(30)) });
    const restored = restoreDraft(menu, draftOf(salgada()));
    expect(restored.values.tierId).toBe('');
    expect(restored.changed).toBe(true);
  });

  it('tamanho novo entra vazio; tamanho que saiu com preço conta como mudança', () => {
    const base = salgada();
    base.cells = { [id(11)]: '40', [id(99)]: '10' };
    const restored = restoreDraft(staffMenu(), draftOf(base));

    expect(restored.values.cells).toEqual({ [id(10)]: '', [id(11)]: '40', [id(12)]: '' });
    expect(restored.changed).toBe(true);
  });

  it('adicional e ingrediente que sumiram saem', () => {
    const menu = staffMenu({
      ingredients: staffMenu().ingredients.filter((i) => i.id !== id(40)),
      optionGroups: [optionGroup(51, { name: 'Calda extra' })],
    });
    const restored = restoreDraft(menu, draftOf(salgada()));

    expect(restored.values.ingredientIds).toEqual([]);
    expect(restored.values.optionGroupIds).toEqual([]);
    expect(restored.changed).toBe(true);
  });

  it('as variações ficam, todas como linhas novas', () => {
    const values = toProductForm(staffMenu(), undefined, BEBIDAS);
    values.variants = [
      { id: id(1), name: 'Lata', price: '5', active: true },
      { id: null, name: '2 L', price: '10', active: false },
    ];
    const restored = restoreDraft(staffMenu(), draftOf(values));

    expect(restored.values.variants.map((v) => [v.id, v.name])).toEqual([
      [null, 'Lata'],
      [null, '2 L'],
    ]);
    expect(restored.changed).toBe(false);
  });
});
