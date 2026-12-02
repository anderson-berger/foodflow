// Estado da página de produtos e as regras dos formulários (spec 004, T09).
import { ApiError } from '@foodflow/api-client';
import { ERRORS, type Product } from '@foodflow/contracts';
import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { groupChanges, groupError, toGroupForm } from '../modules/product-catalog/group-form';
import {
  productChanges,
  productFormError,
  toCreateProductInput,
  toProductForm,
} from '../modules/product-catalog/product-form';
import { moveDown, moveUp } from '../modules/product-catalog/reorder';
import { tabFrom } from '../modules/product-catalog/tabs';
import { CONFLICT_MESSAGE, useProductCatalog } from '../modules/product-catalog/useProductCatalog';
import { useSessionStore } from '../stores/session';
import { api } from './api-mock';
import { meAs, staffProductCatalog } from './fixtures';

vi.mock('../boot/api', () => import('./api-mock'));

beforeEach(() => {
  vi.resetAllMocks();
  setActivePinia(createPinia());
});

const catalogError = (status: number, code: keyof typeof ERRORS) =>
  new ApiError({ status, code, message: ERRORS[code].message });

async function loaded() {
  api.getStaffProductCatalog.mockResolvedValue(staffProductCatalog());
  const state = useProductCatalog();
  await state.load();
  api.getStaffProductCatalog.mockClear();
  return state;
}

const coca = (): Product => staffProductCatalog().products[0]!;
const validForm = () => ({
  ...toProductForm(undefined, staffProductCatalog()),
  name: 'X-Bacon',
  variants: [{ name: 'Simples', price: '6,5' }],
});

describe('reorder', () => {
  it('M1: as pontas não mudam a lista; moveUp no segundo troca os dois primeiros', () => {
    expect(moveUp(['a', 'b', 'c'], 0)).toEqual(['a', 'b', 'c']);
    expect(moveDown(['a', 'b', 'c'], 2)).toEqual(['a', 'b', 'c']);
    expect(moveUp(['a', 'b', 'c'], 1)).toEqual(['b', 'a', 'c']);
    expect(moveDown(['a', 'b', 'c'], 0)).toEqual(['b', 'a', 'c']);
  });

  it('não altera a lista recebida', () => {
    const list = ['a', 'b'];
    moveDown(list, 0);
    expect(list).toEqual(['a', 'b']);
  });
});

describe('product-form', () => {
  it('M2: criação sem variação', () => {
    expect(productFormError({ ...validForm(), variants: [] }, true)).toBe(
      'Cadastre pelo menos uma variação',
    );
  });

  it('M3: o preço "6,5" vira 650 centavos', () => {
    const input = toCreateProductInput(validForm());

    expect(input.variants).toEqual([{ name: 'Simples', priceCents: 650 }]);
    expect(input.categoryId).toBe('Refrigerantes');
  });

  it('M7: preço inválido cita a variação', () => {
    const values = { ...validForm(), variants: [{ name: 'Lata', price: 'abc' }] };

    expect(productFormError(values, true)).toBe('Preço inválido em Lata');
  });

  it('as mensagens saem na ordem da tarefa', () => {
    const values = validForm();

    expect(productFormError({ ...values, categoryId: null }, true)).toBe('Escolha a categoria');
    expect(productFormError({ ...values, name: ' ' }, true)).toBe('Informe o nome');
    expect(productFormError({ ...values, variants: [{ name: '', price: '1' }] }, true)).toBe(
      'Informe o nome de cada variação',
    );
    expect(productFormError(values, true)).toBeNull();
    // Editando, as variações não contam.
    expect(productFormError({ ...values, variants: [] }, false)).toBeNull();
  });

  it('M8: productChanges sem mudança é null; só o nome, só o nome', () => {
    const product = coca();
    const same = toProductForm(product);

    expect(productChanges(product, same)).toBeNull();
    expect(productChanges(product, { ...same, name: ' Coca ' })).toEqual({ name: 'Coca' });
  });

  it('M14: o produto novo começa na primeira categoria e com uma variação vazia', () => {
    const form = toProductForm(undefined, staffProductCatalog());

    expect(form.categoryId).toBe('Refrigerantes');
    expect(form.variants).toEqual([{ name: '', price: '' }]);
  });
});

describe('group-form', () => {
  const group = () => staffProductCatalog().optionGroups[0]!;

  it('M9: mudar só o mínimo manda o mínimo e o máximo', () => {
    const values = { ...toGroupForm(group()), minSelect: 1 };

    expect(groupChanges(group(), values)).toEqual({ minSelect: 1, maxSelect: 1 });
  });

  it('sem mudança, null', () => {
    expect(groupChanges(group(), toGroupForm(group()))).toBeNull();
  });

  it('M10: mínimo maior que o máximo', () => {
    expect(groupError({ name: 'Calda', minSelect: 3, maxSelect: 2 })).toBe(
      'O mínimo passa do máximo',
    );
  });
});

describe('tabs', () => {
  it('a padrão é produtos', () => {
    expect(tabFrom(undefined)).toBe('produtos');
    expect(tabFrom('adicionais')).toBe('adicionais');
  });
});

describe('useProductCatalog', () => {
  it('M11: order_mismatch recarrega e mostra o aviso de conflito', async () => {
    const { save, notice, error } = await loaded();

    const ok = await save(() => Promise.reject(catalogError(422, 'order_mismatch')));

    expect(ok).toBe(false);
    expect(api.getStaffProductCatalog).toHaveBeenCalledTimes(1);
    expect(notice.value).toBe(CONFLICT_MESSAGE);
    expect(error.value).toBeNull();
  });

  it('version_conflict também recarrega', async () => {
    const { save, notice } = await loaded();

    await save(() => Promise.reject(catalogError(409, 'version_conflict')));

    expect(api.getStaffProductCatalog).toHaveBeenCalledTimes(1);
    expect(notice.value).toBe(CONFLICT_MESSAGE);
  });

  it('M12: product_without_variant não recarrega e mostra a mensagem do ERRORS', async () => {
    const { save, notice, error } = await loaded();

    await save(() => Promise.reject(catalogError(422, 'product_without_variant')));

    expect(api.getStaffProductCatalog).not.toHaveBeenCalled();
    expect(error.value).toBe(`${ERRORS.product_without_variant.message}.`);
    expect(notice.value).toBeNull();
  });

  it('gravou: recarrega e devolve true', async () => {
    const { save } = await loaded();

    expect(await save(() => Promise.resolve())).toBe(true);
    expect(api.getStaffProductCatalog).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['owner', true],
    ['attendant', false],
  ] as const)('M13: canManage de %s → %s', async (role, expected) => {
    api.me.mockResolvedValue(meAs(role));
    await useSessionStore().load();

    expect(useProductCatalog().canManage.value).toBe(expected);
  });
});
