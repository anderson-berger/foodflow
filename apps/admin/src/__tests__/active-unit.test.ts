// Unidade ativa das telas de Loja (009 fase B) e o redirecionamento do ?aba=.
import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { abaRedirect } from '../modules/units/aba-redirect';
import { ACTIVE_UNIT_KEY, resolveActiveUnit, useActiveUnitStore } from '../stores/active-unit';
import { useSessionStore } from '../stores/session';
import { api } from './api-mock';
import { COMPANY, meAs, unit } from './fixtures';

vi.mock('../boot/api', () => import('./api-mock'));

const KEY = `${ACTIVE_UNIT_KEY}:${COMPANY.id}`;
const storage = new Map<string, string>();

beforeEach(async () => {
  vi.resetAllMocks();
  storage.clear();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => void storage.set(key, value),
  });
  setActivePinia(createPinia());
  api.me.mockResolvedValue(meAs());
  await useSessionStore().load();
});

const a = unit({ id: 'a', name: 'Centro' });
const b = unit({ id: 'b', name: 'Bairro' });

describe('resolveActiveUnit', () => {
  it('sem unidade, nenhuma', () => {
    expect(resolveActiveUnit([], 'a')).toBeNull();
  });

  it('uma unidade: ela, mesmo com outra guardada', () => {
    expect(resolveActiveUnit([a], 'x')).toBe('a');
  });

  it('várias: a guardada', () => {
    expect(resolveActiveUnit([a, b], 'b')).toBe('b');
  });

  it('várias e a guardada sumiu: a primeira', () => {
    expect(resolveActiveUnit([a, b], 'x')).toBe('a');
    expect(resolveActiveUnit([a, b], null)).toBe('a');
  });
});

describe('store da unidade ativa', () => {
  it('com uma unidade, escolhe sozinha e sem seletor', async () => {
    api.listUnits.mockResolvedValue([a]);
    const store = useActiveUnitStore();
    await store.load();

    expect(store.activeId).toBe('a');
    expect(store.showSelector).toBe(false);
  });

  it('com várias, mostra o seletor e guarda a escolha por empresa', async () => {
    api.listUnits.mockResolvedValue([a, b]);
    const store = useActiveUnitStore();
    await store.load();
    store.select('b');

    expect(store.showSelector).toBe(true);
    expect(store.active?.name).toBe('Bairro');
    expect(storage.get(KEY)).toBe('b');

    setActivePinia(createPinia());
    await useSessionStore().load();
    const again = useActiveUnitStore();
    await again.load();
    expect(again.activeId).toBe('b');
  });

  it('unidade guardada que sumiu cai na primeira', async () => {
    storage.set(KEY, 'sumiu');
    api.listUnits.mockResolvedValue([a, b]);
    const store = useActiveUnitStore();
    await store.load();

    expect(store.activeId).toBe('a');
  });

  it('sem unidade nenhuma: carregado, sem ativa', async () => {
    api.listUnits.mockResolvedValue([]);
    const store = useActiveUnitStore();
    await store.load();

    expect(store.loaded).toBe(true);
    expect(store.activeId).toBeNull();
  });
});

describe('?aba= da unidade', () => {
  it.each(['horarios', 'entrega', 'pagamento'])(
    '%s vai à tela de Loja com a unidade ativa',
    (aba) => {
      const target = abaRedirect({ params: { id: 'b' }, query: { aba } });

      expect(target).toEqual({ path: `/loja/${aba}`, replace: true });
      expect(storage.get(KEY)).toBe('b');
    },
  );

  it.each([{}, { aba: 'dados' }, { aba: 'xyz' }])('%j segue na tela da unidade', (query) => {
    expect(abaRedirect({ params: { id: 'b' }, query })).toBe(true);
    expect(storage.has(KEY)).toBe(false);
  });
});

describe('pausar e retomar', () => {
  const paused = unit({
    id: 'a',
    name: 'Centro',
    status: {
      open: false,
      paused: true,
      closesAt: null,
      opensAt: null,
      timeZone: 'America/Sao_Paulo',
    },
  });

  it('setPaused(true) chama closeUnit e troca a unidade', async () => {
    api.listUnits.mockResolvedValue([a]);
    api.closeUnit.mockResolvedValue(paused);
    const store = useActiveUnitStore();
    await store.load();

    await store.setPaused(true);

    expect(api.closeUnit).toHaveBeenCalledWith('a');
    expect(store.active?.status.paused).toBe(true);
    expect(store.toggling).toBe(false);
  });

  it('setPaused(false) chama openUnit', async () => {
    api.listUnits.mockResolvedValue([paused]);
    api.openUnit.mockResolvedValue(a);
    const store = useActiveUnitStore();
    await store.load();

    await store.setPaused(false);

    expect(api.openUnit).toHaveBeenCalledWith('a');
    expect(store.active?.status.paused).toBe(false);
  });

  it('erro preenche toggleError e solta toggling', async () => {
    api.listUnits.mockResolvedValue([a]);
    api.closeUnit.mockRejectedValue(new TypeError('sem rede'));
    const store = useActiveUnitStore();
    await store.load();

    await store.setPaused(true);

    expect(store.toggleError).not.toBeNull();
    expect(store.toggling).toBe(false);
    expect(store.active?.status.paused).toBe(false);
  });
});
