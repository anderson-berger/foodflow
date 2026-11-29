// Leitura e baixa dos eventos pelo worker (spec 000, seção 11). Tabela global: o worker só
// sabe o tenant depois de travar o evento. Quem grava eventos é o outbox.append.
import type { DB } from '@foodflow/db';
import type { Selectable, Transaction } from 'kysely';

export type OutboxEventRow = Selectable<DB['outboxEvents']>;

export interface Failure {
  attempts: number;
  status: 'pending' | 'dead';
  lastError: string;
  nextAttemptAt: Date;
}

export const outboxRepo = {
  /** Trava o evento vencido mais antigo, pulando os que outro worker já travou. */
  claimNext(trx: Transaction<DB>, now: Date): Promise<OutboxEventRow | undefined> {
    return trx
      .selectFrom('outboxEvents')
      .selectAll()
      .where('status', '=', 'pending')
      .where('nextAttemptAt', '<=', now)
      .orderBy('nextAttemptAt')
      .limit(1)
      .forUpdate()
      .skipLocked()
      .executeTakeFirst();
  },

  async markProcessed(trx: Transaction<DB>, id: string, now: Date): Promise<void> {
    await trx
      .updateTable('outboxEvents')
      .set({ status: 'processed', processedAt: now })
      .where('id', '=', id)
      .execute();
  },

  async markFailed(trx: Transaction<DB>, id: string, failure: Failure): Promise<void> {
    await trx.updateTable('outboxEvents').set(failure).where('id', '=', id).execute();
  },
};
