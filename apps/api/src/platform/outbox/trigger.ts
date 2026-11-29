// Marcação do disparo do worker (spec 000, 6.1). O middleware e o WorkerTrigger entram na T09.
import { AsyncLocalStorage } from 'node:async_hooks';

// Fica fora do TenantTx, que é readonly.
const txsWithEvents = new WeakSet<object>();

/** Chamado pelo outbox.append. */
export const markTxHasOutboxEvents = (tx: object): void => {
  txsWithEvents.add(tx);
};
export const txHasOutboxEvents = (tx: object): boolean => txsWithEvents.has(tx);

export const outboxPending = new AsyncLocalStorage<{ pending: boolean }>();

/** Fora de uma requisição (CLI, testes de repositório, worker) não há store, e nada acontece. */
export function markRequestPending(): void {
  const store = outboxPending.getStore();
  if (store) store.pending = true;
}
