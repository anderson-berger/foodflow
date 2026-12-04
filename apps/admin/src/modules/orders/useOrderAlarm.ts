// O turno e o alarme do painel de pedidos (spec 006, 11.1).
import type { StaffOrder } from '@foodflow/contracts';
import { ref, watch, type Ref } from 'vue';
import {
  createAlarmSound,
  createNotifier,
  createScreenLock,
  type AlarmSound,
  type Notifier,
  type ScreenLock,
} from './browser-alarm';
import { newPending, notificationText, shouldRing } from './order-alarm';

export interface AlarmDeps {
  sound: AlarmSound;
  notifier: Notifier;
  screenLock: ScreenLock;
}

export function useOrderAlarm(
  board: { orders: Ref<StaffOrder[]>; offline: Ref<boolean>; loaded: Ref<boolean> },
  deps: AlarmDeps = {
    sound: createAlarmSound(),
    notifier: createNotifier(),
    screenLock: createScreenLock(),
  },
) {
  const { sound, notifier, screenLock } = deps;
  const shiftStarted = ref(false);
  const notificationsAllowed = ref(false);
  const screenLocked = ref(false);
  const known = new Set<string>();
  let seeded = false;

  async function attempt(run: () => Promise<boolean | void>): Promise<boolean> {
    try {
      return (await run()) !== false;
    } catch {
      return false;
    }
  }

  async function startShift() {
    await attempt(() => sound.unlock());
    notificationsAllowed.value = await attempt(() => notifier.request());
    screenLocked.value = await attempt(() => screenLock.request());
    shiftStarted.value = true;
  }

  watch([board.orders, board.loaded, shiftStarted], () => {
    const orders = board.orders.value;
    if (!board.loaded.value) {
      // Unidade nova: a próxima primeira carga volta a não notificar.
      known.clear();
      seeded = false;
    } else if (!seeded) {
      for (const order of newPending(orders, known)) known.add(order.id);
      seeded = true;
    } else {
      for (const order of newPending(orders, known)) {
        known.add(order.id);
        if (shiftStarted.value && notificationsAllowed.value) {
          const { title, body } = notificationText(order);
          notifier.notify(title, body);
        }
      }
    }
    if (shiftStarted.value) {
      if (shouldRing(orders)) sound.startLoop();
      else sound.stopLoop();
    }
  });

  watch(board.offline, (isOffline, wasOffline) => {
    if (isOffline && !wasOffline && shiftStarted.value) sound.offlineBeep();
  });

  function stop() {
    shiftStarted.value = false;
    sound.stopLoop();
    screenLock.release();
  }

  return { shiftStarted, notificationsAllowed, screenLocked, startShift, stop };
}
