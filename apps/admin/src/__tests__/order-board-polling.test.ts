// Painel de pedidos: consulta periódica, falhas e unidade (spec 006, 11.1; decisão 108).
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  OFFLINE_AFTER,
  ORDERS_UNIT_KEY,
  POLL_MS,
  useOrderBoard,
} from '../modules/orders/useOrderBoard';
import { api } from './api-mock';
import { apiError, staffOrder, unit } from './fixtures';

vi.mock('../boot/api', () => import('./api-mock'));

const cursor = (n: number) => `2026-12-04T15:00:0${n}.000Z`;
const list = (n: number, orders = [staffOrder()]) => ({ orders, cursor: cursor(n) });
const advance = (ms: number) => vi.advanceTimersByTimeAsync(ms);

let board: ReturnType<typeof useOrderBoard>;
let store: Map<string, string>;

beforeEach(() => {
  vi.useFakeTimers();
  vi.resetAllMocks();
  store = new Map();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => void store.set(key, value),
  });
  setActivePinia(createPinia());
  api.listUnits.mockResolvedValue([unit({ id: 'u1', name: 'A' }), unit({ id: 'u2', name: 'B' })]);
  board = useOrderBoard();
});

afterEach(() => {
  board.stop();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('consulta', () => {
  it('M7: a 1ª sem updatedSince, as seguintes com o cursor anterior; o pedido muda de coluna', async () => {
    const order = staffOrder();
    api.listStaffOrders
      .mockResolvedValueOnce(list(1, [order]))
      .mockResolvedValueOnce(list(2, [{ ...order, version: 2, status: 'accepted' }]))
      .mockResolvedValue(list(3, []));

    await board.start();
    expect(board.columns.value.new).toHaveLength(1);
    await advance(POLL_MS);
    expect(board.columns.value.new).toHaveLength(0);
    expect(board.columns.value.in_progress).toHaveLength(1);
    await advance(POLL_MS);

    expect(api.listStaffOrders.mock.calls).toEqual([
      ['u1', undefined],
      ['u1', cursor(1)],
      ['u1', cursor(2)],
    ]);
    expect(board.now.value).toBe(cursor(3));
  });

  it('não empilha: a próxima só é marcada depois da resposta', async () => {
    let release!: (value: unknown) => void;
    api.listStaffOrders.mockReturnValue(new Promise((resolve) => (release = resolve)));

    void board.start();
    await advance(POLL_MS * 5);

    expect(api.listStaffOrders).toHaveBeenCalledTimes(1);
    release(list(1));
  });
});

describe('falhas', () => {
  const fail = () => api.listStaffOrders.mockRejectedValueOnce(new TypeError('rede'));

  it('M8: duas falhas não, três sim, e uma resposta boa volta ao normal', async () => {
    api.listStaffOrders.mockResolvedValueOnce(list(1));
    await board.start();
    fail();
    await advance(POLL_MS);
    fail();
    await advance(POLL_MS);
    expect(board.offline.value).toBe(false);

    fail();
    await advance(POLL_MS);
    expect(board.offline.value).toBe(true);
    expect(OFFLINE_AFTER).toBe(3);
    expect(board.orders.value).toHaveLength(1);

    api.listStaffOrders.mockResolvedValue(list(2, []));
    await advance(POLL_MS);
    expect(board.offline.value).toBe(false);
  });

  it('M9: 401 para de consultar', async () => {
    api.listStaffOrders.mockResolvedValueOnce(list(1));
    await board.start();
    api.listStaffOrders.mockRejectedValue(apiError(401, 'unauthenticated'));
    await advance(POLL_MS);
    const calls = api.listStaffOrders.mock.calls.length;

    await advance(20_000);

    expect(api.listStaffOrders).toHaveBeenCalledTimes(calls);
    expect(board.offline.value).toBe(false);
  });

  it('M12: stop para as chamadas', async () => {
    api.listStaffOrders.mockResolvedValue(list(1));
    await board.start();
    board.stop();

    await advance(20_000);

    expect(api.listStaffOrders).toHaveBeenCalledTimes(1);
  });
});

describe('unidade', () => {
  it('M10: usa a lembrada se está na lista; senão, a primeira', async () => {
    api.listStaffOrders.mockResolvedValue(list(1));
    store.set(ORDERS_UNIT_KEY, 'u2');
    await board.start();
    expect(board.unitId.value).toBe('u2');
    board.stop();

    store.set(ORDERS_UNIT_KEY, 'sumiu');
    board = useOrderBoard();
    await board.start();
    expect(board.unitId.value).toBe('u1');
  });

  it('M10: selectUnit grava a chave, zera os pedidos e consulta sem updatedSince', async () => {
    api.listStaffOrders.mockResolvedValue(list(1));
    await board.start();
    expect(board.orders.value).toHaveLength(1);
    api.listStaffOrders.mockResolvedValue(list(2, []));

    board.selectUnit('u2');
    expect(board.orders.value).toHaveLength(0);
    await advance(0);

    expect(store.get(ORDERS_UNIT_KEY)).toBe('u2');
    expect(api.listStaffOrders).toHaveBeenLastCalledWith('u2', undefined);
  });

  it('M11: a resposta da unidade antiga é descartada', async () => {
    let release!: (value: unknown) => void;
    api.listStaffOrders.mockReturnValueOnce(new Promise((resolve) => (release = resolve)));
    void board.start();
    await advance(0);
    api.listStaffOrders.mockResolvedValue(list(2, []));

    board.selectUnit('u2');
    release(list(1, [staffOrder()]));
    await advance(0);

    expect(board.unitId.value).toBe('u2');
    expect(board.orders.value).toHaveLength(0);
    expect(board.now.value).toBe(cursor(2));
  });

  it('sem unidade nenhuma, nada é consultado', async () => {
    api.listUnits.mockResolvedValue([]);

    await board.start();
    await advance(20_000);

    expect(board.unitId.value).toBeNull();
    expect(api.listStaffOrders).not.toHaveBeenCalled();
  });
});
