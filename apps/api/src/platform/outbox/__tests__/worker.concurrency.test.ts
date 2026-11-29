// O3 (spec 000, seção 15): pool maior para dois workers disputarem a fila (6.4).
import { beforeAll, describe, expect, it } from 'vitest';
import { testConfig } from '../../../../test/http.js';
import { closeDb, initDb } from '../../db/kysely.js';
import type { OutboxHandler } from '../handlers.js';
import { runWorker } from '../worker-loop.js';
import { eventRow, queueEvent, useWorkerQueue, workerClock, workerDeps } from './helpers.js';

const EVENTS = 20;

beforeAll(async () => {
  await closeDb();
  initDb({ ...testConfig().db, max: 10 });
});
useWorkerQueue();

describe('O3. dois workers simultâneos', () => {
  it('cada evento é processado exatamente uma vez, sem um esperar o outro', async () => {
    const clock = workerClock();
    const ids: string[] = [];
    for (let i = 0; i < EVENTS; i++) ids.push((await queueEvent(clock)).id);

    // Os dois primeiros handlers só terminam quando ambos começaram. Sem o SKIP LOCKED,
    // o segundo worker ficaria parado na linha do primeiro, e o prazo estouraria.
    let started = 0;
    let release!: () => void;
    const bothStarted = new Promise<void>((resolve) => (release = resolve));
    let overlapped = true;
    const handled: string[] = [];
    const handler: OutboxHandler = async (_tx, event) => {
      handled.push(event.id);
      if (++started === 2) release();
      const timeout = new Promise<'timeout'>((resolve) => setTimeout(resolve, 2000, 'timeout'));
      if ((await Promise.race([bothStarted, timeout])) === 'timeout') overlapped = false;
    };
    const { deps } = workerDeps(clock, handler);

    await Promise.all([runWorker(deps), runWorker(deps)]);

    expect(overlapped).toBe(true);
    expect(handled.sort()).toEqual(ids.sort());
    const rows = await Promise.all(ids.map(eventRow));
    expect(rows.map((row) => row.status)).toEqual(Array(EVENTS).fill('processed'));
  });
});
