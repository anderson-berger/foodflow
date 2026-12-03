// Disponibilidade (spec 004, 11.2): regras da lista e estado da página (T10).
import { ApiError } from '@foodflow/api-client';
import { ERRORS } from '@foodflow/contracts';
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
import { demoStaffCatalog, meAs, staffCatalog, staffProductCatalog } from './fixtures';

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

describe('filterRows', () => {
  const rows = availabilityRows(demoStaffCatalog(), staffProductCatalog());

  it('M6: "coca" só acha a Coca-Cola e as variações dela', () => {
    expect(filterRows(rows, 'coca').map((row) => `${row.name}|${row.parent}`)).toEqual([
      'Coca-Cola|null',
      'Lata 350 ml|Coca-Cola',
      '2 L|Coca-Cola',
    ]);
  });

  it('M15: sem caixa e sem acento', () => {
    expect(filterRows(rows, 'PUDIM').map((row) => row.name)).toEqual(['Pudim', 'Fatia']);
    const sugar = { ...rows[0]!, name: 'Açúcar', parent: null };
    expect(filterRows([sugar], 'acucar')).toEqual([sugar]);
  });

  it('busca vazia devolve tudo', () => {
    expect(filterRows(rows, '  ')).toEqual(rows);
  });
});

describe('availabilityRows', () => {
  it('M16: sabor, variação e grupo inativos não aparecem', () => {
    const pizza = staffCatalog();
    pizza.flavors[1] = { ...pizza.flavors[1]!, active: false };
    const products = staffProductCatalog();
    const coca = products.products[0]!;
    products.products[0] = {
      ...coca,
      variants: [coca.variants[0]!, { ...coca.variants[1]!, active: false }],
    };
    products.optionGroups[0] = { ...products.optionGroups[0]!, active: false };

    const names = availabilityRows(pizza, products).map((row) => row.id);

    expect(names).not.toContain('flavor-chocolate');
    expect(names).not.toContain('Coca-Cola/2 L');
    expect(names).toContain('Coca-Cola/Lata 350 ml');
    expect(names).not.toContain('Calda extra/Chocolate');
  });

  it('M17: seções na ordem, com as variações logo depois do produto', () => {
    const rows = availabilityRows(demoStaffCatalog(), staffProductCatalog());

    expect([...new Set(rows.map((row) => row.section))]).toEqual([
      'Sabores de pizza',
      'Bordas e adicionais da pizza',
      'Refrigerantes',
      'Sobremesas',
      'Adicionais de produto',
    ]);
    const refri = rows.filter((row) => row.section === 'Refrigerantes');
    expect(refri.map((row) => row.name)).toEqual([
      'Coca-Cola',
      'Lata 350 ml',
      '2 L',
      'Guaraná',
      'Lata 350 ml',
      '2 L',
    ]);
    expect(rows.find((row) => row.target === 'pizza_option')?.parent).toBe('Borda');
    expect(rows.find((row) => row.target === 'product_option')?.parent).toBe('Calda extra');
  });
});

describe('useAvailability', () => {
  async function loadedAs(role: Parameters<typeof meAs>[0]) {
    api.me.mockResolvedValue(meAs(role));
    await useSessionStore().load();
    api.getStaffPizzaCatalog.mockResolvedValue(staffCatalog());
    api.getStaffProductCatalog.mockResolvedValue(staffProductCatalog());
    api.getCatalogSettings.mockResolvedValue(settings);
    const state = useAvailability();
    await state.load();
    api.getStaffPizzaCatalog.mockClear();
    return state;
  }

  it('M18: toggle chama o setAvailability invertido e recarrega', async () => {
    const state = await loadedAs('attendant');
    api.setAvailability.mockResolvedValue({});
    const row = state.rows.value.find((entry) => entry.id === 'flavor-calabresa')!;

    await expect(state.toggle(row)).resolves.toBe(true);

    expect(api.setAvailability).toHaveBeenCalledWith({
      target: 'pizza_flavor',
      id: 'flavor-calabresa',
      soldOut: true,
    });
    expect(api.getStaffPizzaCatalog).toHaveBeenCalledTimes(1);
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
    expect(api.getStaffPizzaCatalog).toHaveBeenCalledTimes(1);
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
    expect(api.getStaffPizzaCatalog).toHaveBeenCalledTimes(1);
  });
});
