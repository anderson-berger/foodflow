// Intervalo que só roda com a aba visível (spec 034b). Ao voltar, consulta na hora.
import { onScopeDispose } from 'vue';

export function useVisibleInterval(fn: () => void, ms: number) {
  let timer: ReturnType<typeof setInterval> | undefined;
  let listening = false;

  const clear = () => {
    clearInterval(timer);
    timer = undefined;
  };
  const visible = () => document.visibilityState !== 'hidden';

  function onChange() {
    clear();
    if (!visible()) return;
    fn();
    timer = setInterval(fn, ms);
  }

  function start() {
    if (!listening) {
      document.addEventListener('visibilitychange', onChange);
      listening = true;
    }
    if (timer === undefined && visible()) timer = setInterval(fn, ms);
  }

  function stop() {
    clear();
    if (listening) document.removeEventListener('visibilitychange', onChange);
    listening = false;
  }

  onScopeDispose(stop);
  return { start, stop };
}
