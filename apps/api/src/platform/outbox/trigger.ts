// Disparo do worker pela API (spec 000, 6.1 e seção 11).
import { AsyncLocalStorage } from 'node:async_hooks';
import { InvokeCommand, LambdaClient } from '@aws-sdk/client-lambda';
import { createMiddleware } from 'hono/factory';
import type { AppEnv } from '../http/context.js';
import { runWorker, type WorkerDeps } from './worker-loop.js';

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

export interface WorkerTrigger {
  /** Pede uma execução do worker, sem esperar que ela termine. */
  trigger(): Promise<void>;
}

/** Stage e prod. Criar uma vez por instância do Lambda, fora do handler. */
export class LambdaWorkerTrigger implements WorkerTrigger {
  constructor(
    private readonly functionName: string,
    private readonly client: Pick<LambdaClient, 'send'> = new LambdaClient({}),
  ) {}

  async trigger(): Promise<void> {
    // Event: o Lambda só aceita o pedido; não espera o worker rodar.
    await this.client.send(
      new InvokeCommand({ FunctionName: this.functionName, InvocationType: 'Event' }),
    );
  }
}

/** Só para o local.ts: roda o worker no mesmo processo, sem esperar. */
export class InProcessWorkerTrigger implements WorkerTrigger {
  constructor(private readonly deps: WorkerDeps) {}

  trigger(): Promise<void> {
    runWorker(this.deps).catch((err: unknown) => {
      this.deps.logger.error({ err }, 'falha no worker');
    });
    return Promise.resolve();
  }
}

/** No máximo um disparo por requisição, e só se ela comitou algum evento. */
export const outboxTrigger = createMiddleware<AppEnv>(async (c, next) => {
  const store = { pending: false };
  // run, e nunca enterWith: o estado não pode vazar para outra requisição.
  await outboxPending.run(store, () => next());
  if (!store.pending) return;
  try {
    // Espera o pedido ser aceito: o Lambda congela o processo depois da resposta.
    await c.get('workerTrigger').trigger();
  } catch (err) {
    // A resposta não muda; a varredura recolhe o evento.
    c.get('logger').error({ err }, 'falha ao disparar o worker');
  }
});
