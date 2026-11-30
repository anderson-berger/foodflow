// Estado da página do cardápio e formulário de tamanho.
import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  sizeCaption,
  sizeChanges,
  toSizeForm,
  toSizeInput,
} from '../modules/pizza-catalog/size-form';
import { tabFrom } from '../modules/pizza-catalog/tabs';
import { CONFLICT_MESSAGE, usePizzaCatalog } from '../modules/pizza-catalog/usePizzaCatalog';
import { useSessionStore } from '../stores/session';
import { api } from './api-mock';
import { apiError, meAs, pizzaSize, staffCatalog } from './fixtures';

vi.mock('../boot/api', () => import('./api-mock'));

beforeEach(() => {
  vi.resetAllMocks();
  setActivePinia(createPinia());
});

async function loaded() {
  api.getStaffPizzaCatalog.mockResolvedValue(staffCatalog());
  const state = usePizzaCatalog();
  await state.load();
  api.getStaffPizzaCatalog.mockClear();
  return state;
}

const missing = (...pairs: [path: string, issue: string][]) =>
  apiError(
    422,
    'prices_incomplete',
    pairs.map(([path, issue]) => ({ path, issue })),
  );

describe('load', () => {
  it('preenche o catálogo', async () => {
    const { catalog, error, loading } = await loaded();

    expect(catalog.value).toEqual(staffCatalog());
    expect(error.value).toBeNull();
    expect(loading.value).toBe(false);
  });

  it('em erro, o catálogo fica null e a mensagem aparece', async () => {
    const { catalog, error, load } = await loaded();
    api.getStaffPizzaCatalog.mockRejectedValue(apiError(500, 'internal_error'));

    await load();

    expect(catalog.value).toBeNull();
    expect(error.value).toBe('erro internal_error.');
  });

  it('mantém o catálogo antigo durante a recarga', async () => {
    const { catalog, load } = await loaded();
    api.getStaffPizzaCatalog.mockReturnValue(new Promise(() => {}));

    void load();

    expect(catalog.value).not.toBeNull();
  });
});

describe('save', () => {
  it('com sucesso, recarrega e devolve true', async () => {
    const { save } = await loaded();
    const call = vi.fn().mockResolvedValue(undefined);

    await expect(save(call)).resolves.toBe(true);

    expect(call).toHaveBeenCalledTimes(1);
    expect(api.getStaffPizzaCatalog).toHaveBeenCalledTimes(1);
  });

  it('com 409, recarrega e avisa do conflito', async () => {
    const { save, notice, error } = await loaded();

    await expect(save(() => Promise.reject(apiError(409, 'version_conflict')))).resolves.toBe(
      false,
    );

    expect(api.getStaffPizzaCatalog).toHaveBeenCalledTimes(1);
    expect(notice.value).toBe(CONFLICT_MESSAGE);
    expect(error.value).toBeNull();
  });

  it('com 409 e a recarga falhando, mostra só o erro da recarga', async () => {
    const { save, notice, error } = await loaded();
    api.getStaffPizzaCatalog.mockRejectedValue(new TypeError('sem rede'));

    await save(() => Promise.reject(apiError(409, 'version_conflict')));

    expect(notice.value).toBeNull();
    expect(error.value).toBe('Não foi possível falar com o servidor. Tente de novo.');
  });

  it('ativando um tamanho: nomeia as faixas e opções sem preço', async () => {
    const { save, error } = await loaded();
    const failure = missing(['tierId', 'tier-tradicional'], ['itemId', 'item-catupiry']);

    await expect(save(() => Promise.reject(failure))).resolves.toBe(false);

    expect(error.value).toBe(
      'Antes de ativar, preencha o preço deste tamanho em: Tradicional, Catupiry.',
    );
  });

  it('gravando preços: nomeia os tamanhos que faltam', async () => {
    const { save, error } = await loaded();

    await save(() => Promise.reject(missing(['sizeId', 'size-grande'])));

    expect(error.value).toBe('Preencha o preço de todos os tamanhos ativos. Falta: Grande.');
  });

  it('id desconhecido fica de fora; sem nenhum nome, vale a mensagem do erro', async () => {
    const { save, error } = await loaded();

    await save(() => Promise.reject(missing(['tierId', 'x'], ['tierId', 'tier-especial'])));
    expect(error.value).toBe('Antes de ativar, preencha o preço deste tamanho em: Especial.');

    await save(() => Promise.reject(missing(['tierId', 'x'])));
    expect(error.value).toBe('Preencha o preço de todos os tamanhos.');
  });

  it('outro erro vira a mensagem dele, sem recarregar', async () => {
    const { save, error } = await loaded();

    await save(() => Promise.reject(apiError(422, 'catalog_limit_reached')));

    expect(error.value).toBe('erro catalog_limit_reached.');
    expect(api.getStaffPizzaCatalog).not.toHaveBeenCalled();
  });

  it('um segundo save durante o primeiro não chama a API', async () => {
    const { save, saving } = await loaded();
    let finish!: () => void;
    const first = save(() => new Promise<void>((resolve) => (finish = resolve)));
    const second = vi.fn();

    await expect(save(second)).resolves.toBe(false);

    expect(second).not.toHaveBeenCalled();
    expect(saving.value).toBe(true);
    finish();
    await expect(first).resolves.toBe(true);
    expect(saving.value).toBe(false);
  });
});

describe('canManage', () => {
  it.each([
    ['owner', true],
    ['attendant', false],
  ] as const)('%s → %s', async (role, expected) => {
    api.me.mockResolvedValue(meAs(role));
    await useSessionStore().load();

    expect(usePizzaCatalog().canManage.value).toBe(expected);
  });
});

describe('formulário de tamanho', () => {
  const original = pizzaSize({ version: 3 });

  it('só o que mudou vai no PATCH, com o version', () => {
    const form = { ...toSizeForm(original), name: 'Média G' };

    expect(sizeChanges(original, form)).toEqual({ version: 3, name: 'Média G' });
  });

  it('diâmetro apagado vai como null', () => {
    const form = { ...toSizeForm(original), diameterCm: '' };

    expect(sizeChanges(original, form)).toEqual({ version: 3, diameterCm: null });
  });

  it('nada mudou → null, mesmo com espaços no nome', () => {
    expect(sizeChanges(original, { ...toSizeForm(original), name: ' Média ' })).toBeNull();
  });

  it('um tamanho novo entra no fim, sem diâmetro', () => {
    const form = { ...toSizeForm(undefined, staffCatalog().sizes), name: 'Família' };

    expect(toSizeInput(form)).toEqual({
      name: 'Família',
      diameterCm: null,
      slices: 8,
      maxFlavors: 2,
      sort: 30,
    });
  });

  it.each([
    [{}, '30 cm · 6 fatias · até 2 sabores'],
    [{ diameterCm: null, slices: 1, maxFlavors: 1 }, '1 fatia · 1 sabor'],
  ])('legenda %j', (overrides, caption) => {
    expect(sizeCaption(pizzaSize(overrides))).toBe(caption);
  });
});

describe('aba da URL', () => {
  it.each([
    ['sabores', 'sabores'],
    [undefined, 'tamanhos'],
    ['xyz', 'tamanhos'],
  ])('?aba=%s → %s', (query, tab) => {
    expect(tabFrom(query)).toBe(tab);
  });
});
