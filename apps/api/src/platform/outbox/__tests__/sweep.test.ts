// Varredura (spec 000, seção 15: O6) e a limpeza do auth_throttle.
import { describe, expect, it, vi } from 'vitest';
import { createTenant, createUnitRaw } from '../../../../test/factories.js';
import { captureLogger, createTestApp } from '../../../../test/http.js';
import { eventsOf, openAllWeek, signInMember } from '../../../modules/units/__tests__/fixtures.js';
import { authApp, throttleRow } from '../../auth/__tests__/helpers.js';
import { getDb } from '../../db/kysely.js';
import { newId } from '../../ids.js';
import { createHandlers } from '../handlers.js';
import { runSweep } from '../sweep.js';
import { useWorkerQueue, workerClock } from './helpers.js';

useWorkerQueue();
// Cada login roda o scrypt de verdade, que é lento de propósito.
vi.setConfig({ testTimeout: 30_000 });

describe('O6. o disparo falha', () => {
  it('a requisição responde normalmente, e a varredura processa o evento', async () => {
    const clock = workerClock();
    const requests = captureLogger();
    const app = authApp({
      clock,
      logger: requests.logger,
      workerTrigger: { trigger: () => Promise.reject(new Error('Lambda fora do ar')) },
    });
    const tenantId = (await createTenant()).id;
    const unitId = await createUnitRaw(tenantId, 'Matriz');
    await openAllWeek(tenantId, unitId);
    const cookie = await signInMember(app, tenantId, 'owner');

    const res = await app.request(`/staff/units/${unitId}/close`, { method: 'POST', cookie });

    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toMatchObject({ isOpen: false });
    expect(requests.lines().filter((line) => line.level === 50)).toMatchObject([
      { msg: 'falha ao disparar o worker', requestId: res.headers.get('x-request-id') },
    ]);
    await expect(eventsOf(unitId)).resolves.toMatchObject([{ status: 'pending' }]);

    const { logger } = captureLogger();
    await runSweep({
      clock,
      logger,
      handlers: createHandlers(logger, clock, createTestApp().imageStorage),
    });

    await expect(eventsOf(unitId)).resolves.toMatchObject([{ status: 'processed' }]);
  });
});

describe('limpeza do auth_throttle', () => {
  it('apaga a janela vencida há mais de 1 dia e mantém a recente', async () => {
    const clock = workerClock();
    const hoursAgo = (hours: number) => new Date(clock.current.getTime() - hours * 60 * 60 * 1000);
    const old = `ip:${newId()}`;
    const recent = `ip:${newId()}`;
    await getDb()
      .insertInto('authThrottle')
      .values([
        { key: old, windowStart: hoursAgo(48), failures: 1 },
        { key: recent, windowStart: hoursAgo(12), failures: 1 },
      ])
      .execute();
    const { logger } = captureLogger();

    await runSweep({ clock, logger, handlers: new Map() });

    await expect(throttleRow(old)).resolves.toBeUndefined();
    await expect(throttleRow(recent)).resolves.toBeDefined();
  });
});
