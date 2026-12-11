// Disponibilidade (spec 004, 11.2): regras da lista e estado da página (T10).
import { ApiError } from '@foodflow/api-client';
import { ERRORS, type StaffMenu } from '@foodflow/contracts';
import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  availabilityLabel,
  availabilityRows,
  filterRows,
} from '../modules/catalog-availability/availability';
import { CONFLICT_MESSAGE, useAvailability } from '../modules/catalog-availability/useAvailability';
import { useSessionStore } from '../stores/session';
import { api } from './api-mock';
import { meAs } from './fixtures';

vi.mock('../boot/api', () => import('./api-mock'));

beforeEach(() => {
  vi.resetAllMocks();
  setActivePinia(createPinia());
});

const settings = { soldOutMode: 'next_day', version: 3, createdAt: null, updatedAt: null } as const;

describe('availabilityLabel', () => {
  it('M4: com until, a hora de São Paulo', () => {
    expect(availabilityLabel({ soldOut: true, until: '2026-12-04T08:00:00.000Z' })).toBe(
      'Volta às 05:00',
    );
  });

  it('M5: esgotado sem until → "Até reativar"; não esgotado → null', () => {
    expect(availabilityLabel({ soldOut: true, until: null })).toBe('Até reativar');
    expect(availabilityLabel({ soldOut: false, until: null })).toBeNull();
  });
});

const av = (soldOut = false) => ({ soldOut, until: null });
const stamps = { createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' };

const variant = (name: string, productId: string, active = true) =>
  ({ id: `${productId}/${name}`, productId, name, active, availability: av() }) as never;
const product = (name: string, categoryId: string, variants: string[] = [], active = true) =>
  ({
    id: name,
    categoryId,
    name,
    active,
    availability: av(),
    variants: variants.map((v) => variant(v, name)),
  }) as never;
const optionItem = (name: string | null, variantId: string | null = null, active = true) =>
  ({
    id: `opt/${name ?? variantId}`,
    name,
    variantId,
    active,
    availability: av(),
    ...stamps,
  }) as never;

/** Duas categorias ativas, uma inativa, e os grupos Adicionais e Combo. */
function menu(): StaffMenu {
  return {
    grids: [],
    tiers: [],
    ingredients: [],
    categories: [
      { id: 'refri', name: 'Refrigerantes', active: true },
      { id: 'sobremesa', name: 'Sobremesas', active: true },
      { id: 'velha', name: 'Velha', active: false },
    ],
    products: [
      product('Coca-Cola', 'refri', ['Lata 350 ml', '2 L']),
      product('Guaraná', 'refri', ['Lata 350 ml', '2 L']),
      product('Pudim', 'sobremesa', ['Fatia']),
      product('Fora', 'sobremesa', [], false),
      product('Sumiu', 'velha'),
    ],
    optionGroups: [
      {
        id: 'calda',
        name: 'Calda extra',
        active: true,
        items: [optionItem('Chocolate'), optionItem('Morango', null, false)],
      },
      { id: 'combo', name: 'Bebida do combo', active: true, items: [optionItem(null, 'v1')] },
      { id: 'off', name: 'Desligado', active: false, items: [optionItem('Ghost')] },
    ],
  } as unknown as StaffMenu;
}

describe('filterRows', () => {
  const rows = availabilityRows(menu());

  it('M6: "coca" só acha a Coca-Cola e as variações dela', () => {
    expect(filterRows(rows, 'coca').map((row) => `${row.name}|${row.parent}`)).toEqual([
      'Coca-Cola|null',
      'Lata 350 ml|Coca-Cola',
      '2 L|Coca-Cola',
    ]);
  });

  it('M15: sem caixa e sem acento', () => {
    expect(filterRows(rows, 'GUARANA').map((row) => row.name)).toEqual([
      'Guaraná',
      'Lata 350 ml',
      '2 L',
    ]);
    const sugar = { ...rows[0]!, name: 'Açúcar', parent: null };
    expect(filterRows([sugar], 'acucar')).toEqual([sugar]);
  });

  it('busca vazia devolve tudo', () => {
    expect(filterRows(rows, '  ')).toEqual(rows);
  });
});

describe('availabilityRows', () => {
  const rows = availabilityRows(menu());

  it('M16: categoria, produto, variação e grupo inativos não aparecem', () => {
    const ids = rows.map((row) => row.id);
    expect(ids).not.toContain('Fora');
    expect(ids).not.toContain('Sumiu');
    expect(ids).not.toContain('opt/Morango');
    expect(ids).not.toContain('opt/Ghost');
    const inactive = menu();
    inactive.products[0]!.variants[1] = variant('2 L', 'Coca-Cola', false);
    expect(availabilityRows(inactive).map((row) => row.id)).not.toContain('Coca-Cola/2 L');
  });

  it('M17: seções na ordem da categoria, com as variações logo depois do produto', () => {
    expect([...new Set(rows.map((row) => row.section))]).toEqual([
      'Refrigerantes',
      'Sobremesas',
      'Adicionais',
    ]);
    expect(rows.filter((row) => row.section === 'Refrigerantes').map((row) => row.target)).toEqual([
      'menu_product',
      'menu_variant',
      'menu_variant',
      'menu_product',
      'menu_variant',
      'menu_variant',
    ]);
  });

  it('a variação única fica escondida: o produto já basta', () => {
    expect(rows.filter((row) => row.section === 'Sobremesas').map((row) => row.name)).toEqual([
      'Pudim',
    ]);
  });

  it('a opção de combo fica fora; o adicional mostra o grupo', () => {
    const extras = rows.filter((row) => row.section === 'Adicionais');
    expect(extras).toHaveLength(1);
    expect(extras[0]).toMatchObject({
      target: 'menu_option',
      name: 'Chocolate',
      parent: 'Calda extra',
    });
  });
});

describe('useAvailability', () => {
  async function loadedAs(role: Parameters<typeof meAs>[0]) {
    api.me.mockResolvedValue(meAs(role));
    await useSessionStore().load();
    api.getStaffMenu.mockResolvedValue(menu());
    api.getCatalogSettings.mockResolvedValue(settings);
    const state = useAvailability();
    await state.load();
    api.getStaffMenu.mockClear();
    return state;
  }

  it('M18: toggle chama o setAvailability invertido e recarrega', async () => {
    const state = await loadedAs('attendant');
    api.setAvailability.mockResolvedValue({});
    const row = state.rows.value.find((entry) => entry.id === 'Pudim')!;

    await expect(state.toggle(row)).resolves.toBe(true);

    expect(api.setAvailability).toHaveBeenCalledWith({
      target: 'menu_product',
      id: 'Pudim',
      soldOut: true,
    });
    expect(api.getStaffMenu).toHaveBeenCalledTimes(1);
  });

  it('M19: a cozinha liga o esgotado, mas não muda o modo', async () => {
    const state = await loadedAs('kitchen');

    expect(state.canToggle.value).toBe(true);
    expect(state.canManage.value).toBe(false);
  });

  it('setMode manda o version atual e recarrega', async () => {
    const state = await loadedAs('owner');
    api.putCatalogSettings.mockResolvedValue({});

    await state.setMode('manual');

    expect(api.putCatalogSettings).toHaveBeenCalledWith({ version: 3, soldOutMode: 'manual' });
    expect(api.getStaffMenu).toHaveBeenCalledTimes(1);
  });

  it('409: recarrega e avisa', async () => {
    const state = await loadedAs('owner');
    api.putCatalogSettings.mockRejectedValue(
      new ApiError({
        status: 409,
        code: 'version_conflict',
        message: ERRORS.version_conflict.message,
      }),
    );

    await expect(state.setMode('manual')).resolves.toBe(false);

    expect(state.notice.value).toBe(CONFLICT_MESSAGE);
    expect(api.getStaffMenu).toHaveBeenCalledTimes(1);
  });
});
