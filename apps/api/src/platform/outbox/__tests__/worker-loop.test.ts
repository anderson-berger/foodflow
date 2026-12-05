// Loop do worker (spec 000, seção 15: O1, O2 e O4).
import { sql } from 'kysely';
import { describe, expect, it } from 'vitest';
import { createTenant, createUnitRaw } from '../../../../test/factories.js';
import { captureLogger, createTestApp } from '../../../../test/http.js';
import { getDb } from '../../db/kysely.js';
import { withTenant } from '../../db/with-tenant.js';
import { newId } from '../../ids.js';
import { outbox } from '../append.js';
import { createHandlers, type OutboxHandler } from '../handlers.js';
import { retryDelayMs, runWorker } from '../worker-loop.js';
import {
  eventRow,
  fail,
  queueEvent,
  succeed,
  useWorkerQueue,
  workerClock,
  workerDeps,
} from './helpers.js';

useWorkerQueue();

const after = (date: Date, ms: number) => new Date(date.getTime() + ms);

/** Cria uma unidade pelo tx do handler: um efeito no banco para conferir commit e rollback. */
const insertUnit =
  (unitId: string): OutboxHandler =>
  async (tx) => {
    await tx
      .insertInto('units')
      .values({
        id: unitId,
        tenantId: tx.tenantId,
        name: 'Do handler',
        phone: null,
        addressLine: null,
      })
      .execute();
  };

const unitExists = async (tenantId: string, unitId: string) =>
  (await withTenant({ tenantId, accountId: null }, (tx) =>
    tx.selectFrom('units').select('id').where('id', '=', unitId).executeTakeFirst(),
  )) !== undefined;

describe('O1. a transação do caso de uso falha depois do append', () => {
  it('o evento não existe', async () => {
    const tenantId = (await createTenant()).id;
    const aggregateId = newId();

    await expect(
      withTenant({ tenantId, accountId: null }, async (tx) => {
        await outbox.append(
          tx,
          { type: 'test.event', aggregateType: 'unit', aggregateId, payload: {} },
          workerClock(),
        );
        throw new Error('desfaz');
      }),
    ).rejects.toThrow('desfaz');

    await expect(
      getDb()
        .selectFrom('outboxEvents')
        .select('id')
        .where('aggregateId', '=', aggregateId)
        .execute(),
    ).resolves.toEqual([]);
  });
});

describe('O2. resultado do handler', () => {
  it('sucesso → processed, com o efeito do handler gravado', async () => {
    const clock = workerClock();
    const { id, tenantId } = await queueEvent(clock);
    const unitId = newId();
    clock.current = after(clock.current, 5000);

    await runWorker(workerDeps(clock, insertUnit(unitId)).deps);

    await expect(eventRow(id)).resolves.toMatchObject({
      status: 'processed',
      processedAt: clock.current,
      attempts: 0,
      lastError: null,
    });
    await expect(unitExists(tenantId, unitId)).resolves.toBe(true);
  });

  it('falha → espera 10 s, 20 s, 40 s…; na 8ª vira dead', async () => {
    const clock = workerClock();
    const { id } = await queueEvent(clock);
    let calls = 0;
    const { deps, lines } = workerDeps(clock, (tx, event) => {
      calls++;
      return fail(tx, event);
    });
    const delays = [10, 20, 40, 80, 160, 320, 640];

    for (const [index, seconds] of delays.entries()) {
      const attemptedAt = clock.current;
      await runWorker(deps);
      const row = await eventRow(id);
      expect(row).toMatchObject({
        status: 'pending',
        attempts: index + 1,
        lastError: 'falhou de propósito',
        nextAttemptAt: after(attemptedAt, seconds * 1000),
        processedAt: null,
      });
      // 1 ms antes da hora, o evento ainda não é pego.
      clock.current = after(row.nextAttemptAt, -1);
      await runWorker(deps);
      expect(calls).toBe(index + 1);
      clock.current = row.nextAttemptAt;
    }

    await runWorker(deps);
    await expect(eventRow(id)).resolves.toMatchObject({ status: 'dead', attempts: 8 });

    clock.current = after(clock.current, 24 * 60 * 60 * 1000);
    await runWorker(deps);
    expect(calls).toBe(8);
    expect(lines().at(-1)).toMatchObject({ eventId: id, status: 'dead', attempts: 8 });
  });

  it('a falha desfaz o que o handler gravou', async () => {
    const clock = workerClock();
    const { id, tenantId } = await queueEvent(clock);
    const unitId = newId();

    await runWorker(
      workerDeps(clock, async (tx, event) => {
        await insertUnit(unitId)(tx, event);
        await fail(tx, event);
      }).deps,
    );

    await expect(eventRow(id)).resolves.toMatchObject({ status: 'pending', attempts: 1 });
    await expect(unitExists(tenantId, unitId)).resolves.toBe(false);
  });

  it('handler que engole um erro de SQL não passa por sucesso', async () => {
    const clock = workerClock();
    const { id } = await queueEvent(clock);

    await runWorker(
      workerDeps(clock, async (tx) => {
        await sql`select 1 / 0`.execute(tx).catch(() => undefined);
      }).deps,
    );

    await expect(eventRow(id)).resolves.toMatchObject({ status: 'pending', attempts: 1 });
  });

  it('um evento que falha não segura os seguintes', async () => {
    const clock = workerClock();
    const broken = await queueEvent(clock);
    const next = await queueEvent(clock);

    await runWorker(
      workerDeps(clock, (tx, event) =>
        event.id === broken.id ? fail(tx, event) : succeed(tx, event),
      ).deps,
    );

    await expect(eventRow(broken.id)).resolves.toMatchObject({ status: 'pending' });
    await expect(eventRow(next.id)).resolves.toMatchObject({ status: 'processed' });
  });

  it('last_error é truncado em 2000 caracteres e não leva o caractere NUL', async () => {
    const clock = workerClock();
    const { id } = await queueEvent(clock);

    await runWorker(
      workerDeps(clock, () => Promise.reject(new Error(`a\0${'b'.repeat(3000)}`))).deps,
    );

    const row = await eventRow(id);
    expect(row.lastError).toBe(`a${'b'.repeat(1999)}`);
  });

  it('a mensagem do erro não vai para o log', async () => {
    const clock = workerClock();
    await queueEvent(clock);
    const { deps, lines } = workerDeps(clock, () => Promise.reject(new Error('dado-sensivel')));

    await runWorker(deps);

    expect(lines()).toHaveLength(1);
    expect(JSON.stringify(lines())).not.toContain('dado-sensivel');
  });

  it('a espera para de crescer em 1 h', () => {
    expect(retryDelayMs(9)).toBe(2_560_000);
    expect(retryDelayMs(10)).toBe(3_600_000);
    expect(retryDelayMs(50)).toBe(3_600_000);
  });
});

describe('O4. tenant do handler', () => {
  it('app_current_tenant() é o tenant de cada evento, e o RLS vale', async () => {
    const clock = workerClock();
    const first = await queueEvent(clock);
    const second = await queueEvent(clock);
    await createUnitRaw(first.tenantId, 'Do primeiro');
    await createUnitRaw(second.tenantId, 'Do segundo');
    const seen = new Map<string, unknown>();

    await runWorker(
      workerDeps(clock, async (tx, event) => {
        const { rows } = await sql`select app_current_tenant() as current,
                                          app_current_account() as account`.execute(tx);
        // Sem filtro de tenant: quem filtra aqui é só o RLS.
        const units = await tx.selectFrom('units').select('name').execute();
        seen.set(event.id, { tx: tx.tenantId, ...(rows[0] as object), units });
      }).deps,
    );

    expect(seen.get(first.id)).toEqual({
      tx: first.tenantId,
      current: first.tenantId,
      account: null,
      units: [{ name: 'Do primeiro' }],
    });
    expect(seen.get(second.id)).toMatchObject({ current: second.tenantId });
  });
});

describe('entrega ao handler', () => {
  it('o payload chega com as chaves como foram gravadas', async () => {
    const clock = workerClock();
    const payload = { snake_key: 1, camelKey: 2, nested: { other_key: [{ deep_key: 3 }] } };
    await queueEvent(clock, { payload });
    let received: unknown;

    await runWorker(
      workerDeps(clock, (_tx, event) => {
        received = event.payload;
        return Promise.resolve();
      }).deps,
    );

    expect(received).toStrictEqual(payload);
  });

  it('tipo sem handler → processed', async () => {
    const clock = workerClock();
    const { id } = await queueEvent(clock, { type: 'constructor' });

    await runWorker(workerDeps(clock, fail).deps);

    await expect(eventRow(id)).resolves.toMatchObject({ status: 'processed' });
  });

  it('o handler de log registra tenantId, type e aggregateId, e nada do payload', async () => {
    const clock = workerClock();
    const { tenantId, aggregateId } = await queueEvent(clock, {
      type: 'unit.status_changed',
      payload: { unitId: 'no-payload', isOpen: true, changedBy: 'quem-mudou' },
    });
    const { logger, lines } = captureLogger();

    await runWorker({
      clock,
      logger,
      handlers: createHandlers(logger, clock, createTestApp().imageStorage),
    });

    expect(lines()).toHaveLength(1);
    const { level, time, pid, hostname, msg, ...fields } = lines()[0]!;
    expect(fields).toEqual({ tenantId, type: 'unit.status_changed', aggregateId });
    expect({ level, msg }).toEqual({ level: 30, msg: 'evento de domínio' });
    expect([time, pid, hostname]).not.toContain(undefined);
  });
});

describe('prazo da execução', () => {
  it('passados 50 s, não pega evento novo', async () => {
    const clock = workerClock();
    const events = [await queueEvent(clock), await queueEvent(clock), await queueEvent(clock)];

    // Cada evento "demora" 30 s.
    await runWorker(
      workerDeps(clock, () => {
        clock.current = after(clock.current, 30_000);
        return Promise.resolve();
      }).deps,
    );

    const statuses = await Promise.all(events.map(async ({ id }) => (await eventRow(id)).status));
    expect(statuses.sort()).toEqual(['pending', 'processed', 'processed']);
  });
});

describe('B6. notBefore (pedidos/base-do-checkout)', () => {
  it('o worker só processa o evento depois da hora marcada', async () => {
    const clock = workerClock();
    const tenantId = (await createTenant()).id;
    const aggregateId = newId();
    const notBefore = after(clock.current, 10 * 60_000);
    await withTenant({ tenantId, accountId: null }, (tx) =>
      outbox.append(
        tx,
        { type: 'test.event', aggregateType: 'unit', aggregateId, payload: {} },
        clock,
        { notBefore },
      ),
    );
    const { id } = await getDb()
      .selectFrom('outboxEvents')
      .select('id')
      .where('aggregateId', '=', aggregateId)
      .executeTakeFirstOrThrow();
    await expect(eventRow(id)).resolves.toMatchObject({
      occurredAt: clock.current,
      nextAttemptAt: notBefore,
    });

    clock.current = after(clock.current, 5 * 60_000);
    await runWorker(workerDeps(clock, succeed).deps);
    await expect(eventRow(id)).resolves.toMatchObject({ status: 'pending' });

    clock.current = after(clock.current, 5 * 60_000);
    await runWorker(workerDeps(clock, succeed).deps);
    await expect(eventRow(id)).resolves.toMatchObject({ status: 'processed' });
  });
});
