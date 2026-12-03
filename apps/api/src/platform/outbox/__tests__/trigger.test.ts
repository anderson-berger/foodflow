// Disparo pela API (spec 000, seção 15: O5) e as duas implementações do WorkerTrigger.
import { InvokeCommand } from '@aws-sdk/client-lambda';
import { describe, expect, it, vi } from 'vitest';
import { createTenant, createUnitRaw } from '../../../../test/factories.js';
import {
  captureLogger,
  createTestApp,
  fakeClock,
  fakeWorkerTrigger,
} from '../../../../test/http.js';
import { openAllWeek, signInMember } from '../../../modules/units/__tests__/fixtures.js';
import { authApp } from '../../auth/__tests__/helpers.js';
import { withTenant } from '../../db/with-tenant.js';
import { newId } from '../../ids.js';
import { outbox } from '../append.js';
import { InProcessWorkerTrigger, LambdaWorkerTrigger, outboxPending } from '../trigger.js';
import { eventRow, queueEvent, useWorkerQueue, workerClock, workerDeps } from './helpers.js';

useWorkerQueue();
// Cada login roda o scrypt de verdade, que é lento de propósito.
vi.setConfig({ testTimeout: 30_000 });

const appendIn = (tenantId: string, then: () => Promise<void> = () => Promise.resolve()) =>
  withTenant({ tenantId, accountId: null }, async (tx) => {
    await outbox.append(
      tx,
      { type: 'test.event', aggregateType: 'unit', aggregateId: newId(), payload: {} },
      fakeClock(),
    );
    await then();
  });

describe('O5. disparo uma vez, depois do commit', () => {
  it('pausar a unidade dispara uma vez; ler e pausar de novo não disparam', async () => {
    const workerTrigger = fakeWorkerTrigger();
    const app = authApp({ workerTrigger });
    const tenantId = (await createTenant()).id;
    const unitId = await createUnitRaw(tenantId, 'Matriz');
    await openAllWeek(tenantId, unitId);
    const cookie = await signInMember(app, tenantId, 'owner');
    const open = () => app.request(`/staff/units/${unitId}/close`, { method: 'POST', cookie });

    expect((await app.request(`/staff/units/${unitId}`, { cookie })).status).toBe(200);
    expect(workerTrigger.calls).toBe(0);

    expect((await open()).status).toBe(200);
    expect(workerTrigger.calls).toBe(1);

    // Já pausada: não há evento novo.
    expect((await open()).status).toBe(200);
    expect(workerTrigger.calls).toBe(1);
  });

  async function appWithStub(run: (tenantId: string) => Promise<unknown>) {
    const workerTrigger = fakeWorkerTrigger();
    const { app } = createTestApp({ workerTrigger });
    const tenantId = (await createTenant()).id;
    app.post('/test/events', async (c) => {
      await run(tenantId);
      return c.body(null, 204);
    });
    const send = () => app.request('/api/test/events', { method: 'POST' });
    return { send, workerTrigger };
  }

  it('transação que falha não dispara', async () => {
    const { send, workerTrigger } = await appWithStub((tenantId) =>
      appendIn(tenantId, () => Promise.reject(new Error('desfaz'))),
    );

    expect((await send()).status).toBe(500);
    expect(workerTrigger.calls).toBe(0);
  });

  it('duas transações com evento → um disparo', async () => {
    const { send, workerTrigger } = await appWithStub(async (tenantId) => {
      await appendIn(tenantId);
      await appendIn(tenantId);
    });

    expect((await send()).status).toBe(204);
    expect(workerTrigger.calls).toBe(1);
  });

  it('erro depois de um commit: o evento existe, então dispara', async () => {
    const { send, workerTrigger } = await appWithStub(async (tenantId) => {
      await appendIn(tenantId);
      throw new Error('falha depois do commit');
    });

    expect((await send()).status).toBe(500);
    expect(workerTrigger.calls).toBe(1);
  });

  it('uma requisição simultânea sem evento não herda a marca da outra', async () => {
    const workerTrigger = fakeWorkerTrigger();
    const { app } = createTestApp({ workerTrigger });
    const tenantId = (await createTenant()).id;
    let finishQuiet!: () => void;
    const quietCanFinish = new Promise<void>((resolve) => (finishQuiet = resolve));
    app.get('/test/quiet', async (c) => {
      await quietCanFinish;
      return c.body(null, 204);
    });
    app.post('/test/events', async (c) => {
      await appendIn(tenantId);
      return c.body(null, 204);
    });

    const quiet = app.request('/api/test/quiet');
    await app.request('/api/test/events', { method: 'POST' });
    expect(workerTrigger.calls).toBe(1);

    finishQuiet();
    await quiet;
    expect(workerTrigger.calls).toBe(1);
  });

  it('o estado da requisição não vaza para quem a chamou (run, e nunca enterWith)', async () => {
    const { send } = await appWithStub((tenantId) => appendIn(tenantId));

    const response = send();
    // Logo após a chamada: com enterWith, o store continuaria ativo neste contexto.
    const leaked = outboxPending.getStore();
    await response;

    expect(leaked).toBeUndefined();
  });

  it('a resposta só sai depois que o disparo volta', async () => {
    let accept!: () => void;
    const accepted = new Promise<void>((resolve) => (accept = resolve));
    let called!: () => void;
    const triggered = new Promise<void>((resolve) => (called = resolve));
    const { app } = createTestApp({
      workerTrigger: {
        trigger: () => {
          called();
          return accepted;
        },
      },
    });
    const tenantId = (await createTenant()).id;
    app.post('/test/events', async (c) => {
      await appendIn(tenantId);
      return c.body(null, 204);
    });

    let responded = false;
    const response = Promise.resolve(app.request('/api/test/events', { method: 'POST' })).then(
      (res) => {
        responded = true;
        return res;
      },
    );
    await triggered;
    await new Promise((resolve) => setImmediate(resolve));
    expect(responded).toBe(false);

    accept();
    expect((await response).status).toBe(204);
  });
});

describe('LambdaWorkerTrigger', () => {
  it('invoca a função de forma assíncrona', async () => {
    const send = vi.fn().mockResolvedValue({});

    await new LambdaWorkerTrigger('foodflow-worker', { send }).trigger();

    expect(send).toHaveBeenCalledTimes(1);
    const command = send.mock.calls[0]![0] as InvokeCommand;
    expect(command).toBeInstanceOf(InvokeCommand);
    expect(command.input).toEqual({ FunctionName: 'foodflow-worker', InvocationType: 'Event' });
  });
});

describe('InProcessWorkerTrigger', () => {
  it('não espera o worker, que processa a fila em seguida', async () => {
    const clock = workerClock();
    const { id } = await queueEvent(clock);
    let finish!: () => void;
    const canFinish = new Promise<void>((resolve) => (finish = resolve));
    const { deps } = workerDeps(clock, () => canFinish);

    await new InProcessWorkerTrigger(deps).trigger();

    finish();
    await vi.waitFor(async () => {
      await expect(eventRow(id)).resolves.toMatchObject({ status: 'processed' });
    });
  });

  it('erro do worker só vai para o log', async () => {
    const { logger, lines } = captureLogger();
    const broken = {
      now: (): Date => {
        throw new Error('relógio quebrado');
      },
    };

    await new InProcessWorkerTrigger({ clock: broken, logger, handlers: new Map() }).trigger();

    await vi.waitFor(() => {
      expect(lines()).toMatchObject([{ msg: 'falha no worker' }]);
    });
  });
});
