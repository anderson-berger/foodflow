// E1 e E2 (spec 007, decisão 121) e a limpeza do dev:seed (I5).
import { describe, expect, it } from 'vitest';
import { createTenant } from '../../../../test/factories.js';
import { captureLogger } from '../../../../test/http.js';
import { withTenant } from '../../db/with-tenant.js';
import { newId } from '../../ids.js';
import { createHandlers } from '../../outbox/handlers.js';
import { runSweep } from '../../outbox/sweep.js';
import { useWorkerQueue, workerClock } from '../../outbox/__tests__/helpers.js';
import { clearIncomingImages } from '../disk-storage.js';
import { appendImageDiscarded, imageDiscarded } from '../image-discarded.js';
import { diskStorage, fixture, incoming } from './helpers.js';
import type { OutboxEventRow } from '../../outbox/outbox.repo.js';
import { getDb } from '../../db/kysely.js';

useWorkerQueue();

describe('E1. image.discarded', () => {
  it('a varredura apaga o arquivo; rodar o handler de novo não falha', async () => {
    const clock = workerClock();
    const disk = diskStorage(clock);
    const tenantId = (await createTenant()).id;
    const key = `t/${tenantId}/logo/${newId()}.webp`;
    disk.put(key, fixture('logo-512.webp'));
    const aggregateId = newId();
    await withTenant({ tenantId, accountId: null }, (tx) =>
      appendImageDiscarded(tx, { aggregateType: 'appearance', aggregateId, key }, clock),
    );

    const { logger } = captureLogger();
    await runSweep({ clock, logger, handlers: createHandlers(logger, clock, disk.storage) });

    expect(disk.exists(key)).toBe(false);
    const event = await getDb()
      .selectFrom('outboxEvents')
      .selectAll()
      .where('aggregateId', '=', aggregateId)
      .executeTakeFirstOrThrow();
    expect(event.status).toBe('processed');

    const handler = imageDiscarded(disk.storage);
    await withTenant({ tenantId, accountId: null }, (tx) => handler(tx, event));
  });
});

describe('E2. payload inválido', () => {
  it('sem key: lança erro', async () => {
    const disk = diskStorage();
    const handler = imageDiscarded(disk.storage);
    const tenantId = (await createTenant()).id;
    const event = { payload: {} } as OutboxEventRow;
    await expect(
      withTenant({ tenantId, accountId: null }, (tx) => handler(tx, event)),
    ).rejects.toThrow();
  });
});

describe('I5. dev:seed', () => {
  it('apaga as temporárias de todos os tenants e mantém as finais', async () => {
    const disk = diskStorage();
    const a = newId();
    const b = newId();
    const temps = [incoming(a), incoming(b, 'jpg')];
    const final = `t/${a}/logo/${newId()}.webp`;
    for (const key of [...temps, final]) disk.put(key, fixture('logo-512.webp'));

    await clearIncomingImages(disk.dir);

    expect(temps.map(disk.exists)).toEqual([false, false]);
    expect(disk.exists(final)).toBe(true);
  });

  it('diretório inexistente: nada acontece', async () => {
    await expect(clearIncomingImages('/tmp/foodflow-nao-existe-img')).resolves.toBeUndefined();
  });
});
