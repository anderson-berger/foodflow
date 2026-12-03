// A única forma de escrever em outbox_events (spec 000, seção 11).
import type { DB } from '@foodflow/db';
import type { Insertable } from 'kysely';
import type { Clock } from '../clock.js';
import type { TenantTx } from '../db/with-tenant.js';
import { newId } from '../ids.js';
import { markTxHasOutboxEvents } from './trigger.js';

export interface OutboxEvent {
  type: string;
  aggregateType: string;
  aggregateId: string;
  payload: Insertable<DB['outboxEvents']>['payload'];
}

export const outbox = {
  /**
   * Grava na mesma transação do fato, com o tenant dela (decisão 15).
   * `notBefore` adia o processamento (cancelamento automático, decisão 112).
   */
  async append(
    tx: TenantTx,
    event: OutboxEvent,
    clock: Clock,
    options: { notBefore?: Date } = {},
  ): Promise<void> {
    const now = clock.now();
    await tx
      .insertInto('outboxEvents')
      .values({
        id: newId(),
        tenantId: tx.tenantId,
        type: event.type,
        aggregateType: event.aggregateType,
        aggregateId: event.aggregateId,
        payload: event.payload,
        // Pelo relógio injetado, e não pelo default: o worker compara estas colunas com ele (6.3).
        occurredAt: now,
        nextAttemptAt: options.notBefore ?? now,
        lastError: null,
        processedAt: null,
      })
      .execute();
    markTxHasOutboxEvents(tx);
  },
};
