// Loop do worker: um evento por transação (spec 000, seção 11).
import { sql } from 'kysely';
import type { Clock } from '../clock.js';
import { getDb } from '../db/kysely.js';
import type { Logger } from '../log.js';
import type { HandlerRegistry } from './handlers.js';
import { outboxRepo } from './outbox.repo.js';
import { bindTenant } from './tenant-tx.js';

export const MAX_ATTEMPTS = 8;
const DEFAULT_DEADLINE_MS = 50_000;
const MAX_ERROR_LENGTH = 2000;

export interface WorkerDeps {
  clock: Clock;
  handlers: HandlerRegistry;
  logger: Logger;
  /** Duração máxima da execução. Passado o prazo, nenhum evento novo é travado. */
  deadlineMs?: number;
}

/** Espera depois da n-ésima falha: 10 s, 20 s, 40 s… até 1 h. */
export const retryDelayMs = (attempts: number): number =>
  Math.min(10_000 * 2 ** (attempts - 1), 60 * 60 * 1000);

// O Postgres não aceita o caractere NUL em texto. Se a baixa da falha falhasse, o evento
// voltaria a ser o primeiro da fila em toda execução e travaria os demais.
const errorMessage = (err: unknown): string =>
  (err instanceof Error ? err.message : String(err))
    .replaceAll('\0', '')
    .slice(0, MAX_ERROR_LENGTH);

/** Processa o próximo evento vencido. Devolve false quando não há nenhum. */
function processNext({ clock, handlers, logger }: WorkerDeps): Promise<boolean> {
  return getDb()
    .transaction()
    .execute(async (trx) => {
      const now = clock.now();
      const event = await outboxRepo.claimNext(trx, now);
      if (!event) return false;

      const tx = await bindTenant(trx, event.tenantId);
      // A falha desfaz o que os handlers gravaram, sem soltar a trava do evento.
      await sql`savepoint outbox_handlers`.execute(trx);
      try {
        for (const handler of handlers.get(event.type) ?? []) await handler(tx, event);
        // Dentro do try: se um handler engoliu um erro de SQL, é aqui que a transação acusa.
        await sql`release savepoint outbox_handlers`.execute(trx);
        await outboxRepo.markProcessed(trx, event.id, now);
      } catch (err) {
        await sql`rollback to savepoint outbox_handlers`.execute(trx);
        const attempts = event.attempts + 1;
        const status = attempts >= MAX_ATTEMPTS ? 'dead' : 'pending';
        await outboxRepo.markFailed(trx, event.id, {
          attempts,
          status,
          lastError: errorMessage(err),
          nextAttemptAt: new Date(now.getTime() + retryDelayMs(attempts)),
        });
        // A mensagem do erro fica só em last_error, porque pode citar dados do payload.
        const { id: eventId, tenantId, type, aggregateId } = event;
        logger[status === 'dead' ? 'error' : 'warn'](
          { eventId, tenantId, type, aggregateId, attempts, status },
          'falha ao processar evento',
        );
      }
      return true;
    });
}

/** Processa até esvaziar a fila de vencidos ou estourar o prazo, o que vier primeiro. */
export async function runWorker(deps: WorkerDeps): Promise<void> {
  const stopAt = deps.clock.now().getTime() + (deps.deadlineMs ?? DEFAULT_DEADLINE_MS);
  while (deps.clock.now().getTime() < stopAt) {
    if (!(await processNext(deps))) return;
  }
}
