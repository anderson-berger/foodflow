// outbox_events é global e o banco não é limpo entre testes: um worker pegaria os eventos
// de outros arquivos. Por isso, quem roda o worker nos testes:
// - usa um relógio no ano 2000, que não enxerga os eventos dos demais (relógio de 2026 em diante);
// - chama useWorkerQueue(), que roda esses arquivos um de cada vez e esvazia a faixa reservada.
import pg from 'pg';
import { afterAll, beforeAll, beforeEach } from 'vitest';
import { createTenant } from '../../../../test/factories.js';
import { captureLogger, fakeClock, testConfig } from '../../../../test/http.js';
import type { Clock } from '../../clock.js';
import { getDb } from '../../db/kysely.js';
import { withTenant } from '../../db/with-tenant.js';
import { newId } from '../../ids.js';
import { outbox, type OutboxEvent } from '../append.js';
import type { OutboxHandler } from '../handlers.js';
import type { OutboxEventRow } from '../outbox.repo.js';
import type { WorkerDeps } from '../worker-loop.js';

const RESERVED_BEFORE = new Date('2020-01-01T00:00:00Z');
const QUEUE_LOCK = 9_000_001;

export const workerClock = () => fakeClock(new Date('2000-01-01T12:00:00Z'));

const purge = () =>
  getDb().deleteFrom('outboxEvents').where('occurredAt', '<', RESERVED_BEFORE).execute();

export function useWorkerQueue(): void {
  // Conexão própria: a trava dura o arquivo inteiro e não pode ocupar o pool dos testes.
  let client: pg.Client;
  beforeAll(async () => {
    client = new pg.Client({ connectionString: testConfig().db.connectionString });
    await client.connect();
    await client.query('select pg_advisory_lock($1)', [QUEUE_LOCK]);
  }, 60_000);
  beforeEach(async () => {
    await purge();
  });
  afterAll(async () => {
    await purge();
    // Fechar a conexão solta a trava.
    await client.end();
  });
}

/** Grava um evento pelo outbox.append, num tenant novo. */
export async function queueEvent(clock: Clock, event: Partial<OutboxEvent> = {}) {
  const tenantId = (await createTenant()).id;
  const aggregateId = event.aggregateId ?? newId();
  await withTenant({ tenantId, accountId: null }, (tx) =>
    outbox.append(
      tx,
      { type: 'test.event', aggregateType: 'unit', payload: {}, ...event, aggregateId },
      clock,
    ),
  );
  const row = await getDb()
    .selectFrom('outboxEvents')
    .select('id')
    .where('aggregateId', '=', aggregateId)
    .executeTakeFirstOrThrow();
  return { id: row.id, tenantId, aggregateId };
}

export const eventRow = (id: string): Promise<OutboxEventRow> =>
  getDb().selectFrom('outboxEvents').selectAll().where('id', '=', id).executeTakeFirstOrThrow();

/** Dependências do worker com um único handler, para o tipo 'test.event'. */
export function workerDeps(clock: Clock, handler: OutboxHandler) {
  const { logger, lines } = captureLogger();
  const deps: WorkerDeps = { clock, logger, handlers: new Map([['test.event', [handler]]]) };
  return { deps, lines };
}

export const succeed: OutboxHandler = () => Promise.resolve();
export const fail: OutboxHandler = () => Promise.reject(new Error('falhou de propósito'));
