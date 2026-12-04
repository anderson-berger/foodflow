// Som, notificação e Wake Lock do navegador (spec 006, 11.1). Qualquer erro é engolido: o painel segue sem som.

export interface AlarmSound {
  unlock(): Promise<void>;
  startLoop(): void;
  stopLoop(): void;
  offlineBeep(): void;
}
export interface Notifier {
  request(): Promise<boolean>;
  notify(title: string, body: string): void;
}
export interface ScreenLock {
  request(): Promise<boolean>;
  release(): void;
}

const LOOP_MS = 1_500;

export function createAlarmSound(): AlarmSound {
  let context: AudioContext | null = null;
  let timer: ReturnType<typeof setInterval> | undefined;

  function beep(frequency: number, startIn: number, duration: number) {
    if (!context) return;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.frequency.value = frequency;
    gain.gain.value = 0.3;
    oscillator.connect(gain).connect(context.destination);
    const start = context.currentTime + startIn;
    oscillator.start(start);
    oscillator.stop(start + duration);
  }

  function ring() {
    try {
      beep(880, 0, 0.2);
      beep(660, 0.25, 0.2);
    } catch {
      // Sem som.
    }
  }

  return {
    async unlock() {
      context ??= new AudioContext();
      await context.resume();
    },
    startLoop() {
      if (timer !== undefined) return;
      ring();
      timer = setInterval(ring, LOOP_MS);
    },
    stopLoop() {
      clearInterval(timer);
      timer = undefined;
    },
    offlineBeep() {
      try {
        beep(220, 0, 0.8);
      } catch {
        // Sem som.
      }
    },
  };
}

export function createNotifier(): Notifier {
  return {
    async request() {
      try {
        if (typeof Notification === 'undefined') return false;
        if (Notification.permission === 'granted') return true;
        if (Notification.permission === 'denied') return false;
        return (await Notification.requestPermission()) === 'granted';
      } catch {
        return false;
      }
    },
    notify(title, body) {
      try {
        if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
        new Notification(title, { body });
      } catch {
        // Sem notificação.
      }
    },
  };
}

export function createScreenLock(): ScreenLock {
  let sentinel: WakeLockSentinel | null = null;
  let active = false;

  async function acquire(): Promise<boolean> {
    try {
      if (!('wakeLock' in navigator)) return false;
      sentinel = await navigator.wakeLock.request('screen');
      return true;
    } catch {
      return false;
    }
  }

  // O navegador solta o bloqueio com a aba oculta: pede de novo quando ela volta.
  function onVisible() {
    if (active && document.visibilityState === 'visible') void acquire();
  }

  return {
    async request() {
      active = true;
      document.addEventListener('visibilitychange', onVisible);
      return acquire();
    },
    release() {
      active = false;
      document.removeEventListener('visibilitychange', onVisible);
      void sentinel?.release().catch(() => undefined);
      sentinel = null;
    },
  };
}
