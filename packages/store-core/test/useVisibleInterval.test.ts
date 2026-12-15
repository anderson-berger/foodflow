// useVisibleInterval: só roda com a aba visível; ao voltar, consulta na hora (034b).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { effectScope } from 'vue';
import { useVisibleInterval } from '../src/index.js';

function setVisibility(state: 'visible' | 'hidden') {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });
  document.dispatchEvent(new Event('visibilitychange'));
}

beforeEach(() => {
  vi.useFakeTimers();
  setVisibility('visible');
});
afterEach(() => {
  vi.useRealTimers();
});

function make(ms = 1000) {
  const fn = vi.fn();
  const scope = effectScope();
  const poll = scope.run(() => useVisibleInterval(fn, ms))!;
  return { fn, scope, poll };
}

describe('useVisibleInterval', () => {
  it('visível: chama a cada intervalo', async () => {
    const { fn, poll } = make();
    poll.start();
    await vi.advanceTimersByTimeAsync(3000);
    expect(fn).toHaveBeenCalledTimes(3);
    poll.stop();
  });

  it('escondida: nenhuma chamada', async () => {
    const { fn, poll } = make();
    poll.start();
    setVisibility('hidden');
    await vi.advanceTimersByTimeAsync(10_000);
    expect(fn).not.toHaveBeenCalled();
    poll.stop();
  });

  it('ao voltar: chama na hora e a próxima só depois do intervalo', async () => {
    const { fn, poll } = make();
    poll.start();
    setVisibility('hidden');
    await vi.advanceTimersByTimeAsync(5000);
    setVisibility('visible');
    expect(fn).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(999);
    expect(fn).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(fn).toHaveBeenCalledTimes(2);
    poll.stop();
  });

  it('start com a aba escondida não chama nada até ela voltar', async () => {
    setVisibility('hidden');
    const { fn, poll } = make();
    poll.start();
    await vi.advanceTimersByTimeAsync(5000);
    expect(fn).not.toHaveBeenCalled();
    setVisibility('visible');
    expect(fn).toHaveBeenCalledTimes(1);
    poll.stop();
  });

  it('stop e o fim do escopo param tudo, inclusive a volta da aba', async () => {
    const a = make();
    a.poll.start();
    a.poll.stop();
    const b = make();
    b.poll.start();
    b.scope.stop();
    setVisibility('hidden');
    setVisibility('visible');
    await vi.advanceTimersByTimeAsync(5000);
    expect(a.fn).not.toHaveBeenCalled();
    expect(b.fn).not.toHaveBeenCalled();
  });

  it('start duas vezes cria um intervalo só', async () => {
    const { fn, poll } = make();
    poll.start();
    poll.start();
    await vi.advanceTimersByTimeAsync(2000);
    expect(fn).toHaveBeenCalledTimes(2);
    poll.stop();
  });
});
