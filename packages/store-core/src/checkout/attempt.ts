// A tentativa de pedido (spec 006, P14 e decisão 114): a chave e o token nascem juntos e
// valem até o pedido dar certo. Ficam na memória, e não no localStorage.
import { defineStore } from 'pinia';
import { shallowRef } from 'vue';

export interface Attempt {
  idempotencyKey: string;
  trackingToken: string;
}

/** 32 bytes aleatórios em base64url, sem preenchimento: 43 caracteres. */
export function newTrackingToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '');
}

export const useAttemptStore = defineStore('attempt', () => {
  const current = shallowRef<Attempt | null>(null);

  /** A tentativa em andamento; sem ela, nasce uma. */
  function ensure(): Attempt {
    current.value ??= {
      idempotencyKey: crypto.randomUUID(),
      trackingToken: newTrackingToken(),
    };
    return current.value;
  }

  function discard() {
    current.value = null;
  }

  return { current, ensure, discard };
});
