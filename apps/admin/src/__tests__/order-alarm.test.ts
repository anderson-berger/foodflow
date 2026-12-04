// Alarme e turno do painel (spec 006, 11.1; M2, L1 a L9).
import type { StaffOrder } from '@foodflow/contracts';
import { nextTick, ref } from 'vue';
import { describe, expect, it, vi } from 'vitest';
import { newPending, notificationText, shouldRing } from '../modules/orders/order-alarm';
import { useOrderAlarm } from '../modules/orders/useOrderAlarm';
import { staffOrder } from './fixtures';

describe('shouldRing', () => {
  it('M2: toca com um pending; não toca sem nenhum', () => {
    expect(shouldRing([staffOrder({ status: 'accepted' }), staffOrder()])).toBe(true);
    expect(
      shouldRing([staffOrder({ status: 'accepted' }), staffOrder({ status: 'cancelled' })]),
    ).toBe(false);
  });
});

describe('newPending', () => {
  it('L1: só o pending que não estava em known, por number', () => {
    const a = staffOrder({ number: 5 });
    const b = staffOrder({ number: 3 });
    const c = staffOrder({ number: 1, status: 'accepted' });

    expect(newPending([a, b, c], new Set([a.id]))).toEqual([b]);
    expect(newPending([a, b], new Set()).map((o) => o.number)).toEqual([3, 5]);
  });
});

describe('notificationText', () => {
  it('L2: título com o número; corpo com nome, lugar e total', () => {
    const order = staffOrder({ number: 12, totalCents: 5400 });

    expect(notificationText(order)).toEqual({
      title: 'Pedido #12',
      body: 'Maria · Retirada · R$ 54,00',
    });
  });
});

function setup() {
  const orders = ref<StaffOrder[]>([]);
  const offline = ref(false);
  const loaded = ref(false);
  const deps = {
    sound: {
      unlock: vi.fn().mockResolvedValue(undefined),
      startLoop: vi.fn(),
      stopLoop: vi.fn(),
      offlineBeep: vi.fn(),
    },
    notifier: { request: vi.fn().mockResolvedValue(true), notify: vi.fn() },
    screenLock: { request: vi.fn().mockResolvedValue(true), release: vi.fn() },
  };
  const alarm = useOrderAlarm({ orders, offline, loaded }, deps);
  return { orders, offline, loaded, deps, alarm };
}

describe('useOrderAlarm', () => {
  it('L3: o screenLock falhando não impede o resto', async () => {
    const { deps, alarm } = setup();
    deps.screenLock.request.mockRejectedValue(new Error('sem suporte'));

    await alarm.startShift();

    expect(deps.sound.unlock).toHaveBeenCalled();
    expect(deps.notifier.request).toHaveBeenCalled();
    expect(alarm.shiftStarted.value).toBe(true);
    expect(alarm.notificationsAllowed.value).toBe(true);
    expect(alarm.screenLocked.value).toBe(false);
  });

  it('L4: sem turno, o pending não toca', async () => {
    const { orders, loaded, deps } = setup();
    loaded.value = true;
    await nextTick();

    orders.value = [staffOrder()];
    await nextTick();

    expect(deps.sound.startLoop).not.toHaveBeenCalled();
  });

  it('L5: toca com o pending e para quando ele sai', async () => {
    const { orders, loaded, deps, alarm } = setup();
    await alarm.startShift();
    loaded.value = true;
    await nextTick();
    const order = staffOrder();

    orders.value = [order];
    await nextTick();
    expect(deps.sound.startLoop).toHaveBeenCalled();

    orders.value = [{ ...order, status: 'accepted', version: 2 }];
    await nextTick();
    expect(deps.sound.stopLoop).toHaveBeenCalled();
  });

  it('L6: a primeira carga não notifica; o terceiro pedido sim', async () => {
    const { orders, loaded, deps, alarm } = setup();
    await alarm.startShift();
    const first = [staffOrder(), staffOrder()];

    orders.value = first;
    loaded.value = true;
    await nextTick();
    expect(deps.notifier.notify).not.toHaveBeenCalled();
    expect(deps.sound.startLoop).toHaveBeenCalled();

    const third = staffOrder({ number: 99 });
    orders.value = [...first, third];
    await nextTick();
    expect(deps.notifier.notify).toHaveBeenCalledTimes(1);
    expect(deps.notifier.notify.mock.calls[0]?.[0]).toBe('Pedido #99');
  });

  it('L7: sem permissão de notificação, não notifica e o loop toca', async () => {
    const { orders, loaded, deps, alarm } = setup();
    deps.notifier.request.mockResolvedValue(false);
    await alarm.startShift();
    loaded.value = true;
    await nextTick();

    orders.value = [staffOrder()];
    await nextTick();

    expect(deps.notifier.notify).not.toHaveBeenCalled();
    expect(deps.sound.startLoop).toHaveBeenCalled();
  });

  it('L8: offline false, true, true, false, true dá dois bipes', async () => {
    const { offline, deps, alarm } = setup();
    await alarm.startShift();

    for (const value of [true, true, false, true]) {
      offline.value = value;
      await nextTick();
    }

    expect(deps.sound.offlineBeep).toHaveBeenCalledTimes(2);
  });

  it('L9: stop para o loop e solta a tela', async () => {
    const { orders, loaded, deps, alarm } = setup();
    await alarm.startShift();
    loaded.value = true;
    orders.value = [staffOrder()];
    await nextTick();

    alarm.stop();

    expect(deps.sound.stopLoop).toHaveBeenCalled();
    expect(deps.screenLock.release).toHaveBeenCalled();
  });

  it('troca de unidade: a nova primeira carga não notifica', async () => {
    const { orders, loaded, deps, alarm } = setup();
    await alarm.startShift();
    orders.value = [staffOrder()];
    loaded.value = true;
    await nextTick();

    orders.value = [];
    loaded.value = false;
    await nextTick();
    orders.value = [staffOrder()];
    loaded.value = true;
    await nextTick();

    expect(deps.notifier.notify).not.toHaveBeenCalled();
  });
});
