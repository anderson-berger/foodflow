// F1, F2, F4 a F7 (tarefa catalogo/fotos-api; spec 007, I2 a I8): foto do produto.
import {
  mkdirSync,
  mkdtempSync,
  existsSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { Product, StaffProductCatalog } from '@foodflow/contracts';
import { describe, expect, it, vi } from 'vitest';
import { captureLogger } from '../../../../test/http.js';
import { errorCode } from '../../../platform/auth/__tests__/helpers.js';
import { getDb } from '../../../platform/db/kysely.js';
import { newId } from '../../../platform/ids.js';
import { DiskImageStorage } from '../../../platform/images/disk-storage.js';
import { createHandlers } from '../../../platform/outbox/handlers.js';
import { runSweep } from '../../../platform/outbox/sweep.js';
import { useWorkerQueue, workerClock } from '../../../platform/outbox/__tests__/helpers.js';
import type { OutboxEventRow } from '../../../platform/outbox/outbox.repo.js';
import {
  catalogOf,
  fullProductCatalogOf,
  productOf,
  productStaffSetup,
  staffProductOf,
} from './fixtures.js';

// Cada login roda o scrypt de verdade, que é lento de propósito.
vi.setConfig({ testTimeout: 30_000 });
useWorkerQueue();

/** As fixtures reais (ImageMagick) ficam com o armazenamento de imagens. */
const fixture = (name: string): Uint8Array =>
  new Uint8Array(
    readFileSync(new URL(`../../../platform/images/__tests__/fixtures/${name}`, import.meta.url)),
  );

async function setup() {
  const clock = workerClock();
  const dir = mkdtempSync(join(tmpdir(), 'foodflow-img-'));
  const storage = new DiskImageStorage({ dir, secret: 'segredo-de-teste', clock });
  const s = await productStaffSetup('owner', undefined, { clock, imageStorage: storage });
  /** Põe uma temporária direto no disco, como se o envio tivesse acontecido. */
  const stage = (name: string, ownerTenantId = s.tenantId) => {
    const key = `t/${ownerTenantId}/incoming/${newId()}.webp`;
    const file = join(dir, key);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, fixture(name));
    return key;
  };
  const exists = (key: string) => existsSync(join(dir, key));
  /** O que existe em t/<tenant>/photo/ (a final), para provar que nada foi copiado. */
  const finals = (tenantId: string) => {
    const photos = join(dir, 't', tenantId, 'photo');
    return existsSync(photos) ? readdirSync(photos) : [];
  };
  return { ...s, clock, storage, stage, exists, finals };
}
type Setup = Awaited<ReturnType<typeof setup>>;

const photoUrl = (tenantId: string) =>
  new RegExp(`^/img/t/${tenantId}/photo/[0-9a-f-]{36}\\.webp$`);

const putPhoto = (s: Setup, productId: string, key: string) =>
  s.send('PUT', `/staff/products/products/${productId}/photo`, { key });
const deletePhoto = (s: Setup, productId: string) =>
  s.send('DELETE', `/staff/products/products/${productId}/photo`);
const parseProduct = async (res: Response) => Product.parse(await res.json());
const coca = async (s: Setup) =>
  staffProductOf(await fullProductCatalogOf(s.tenantId), 'Coca-Cola');

const discardedFor = (tenantId: string) =>
  getDb()
    .selectFrom('outboxEvents')
    .selectAll()
    .where('tenantId', '=', tenantId)
    .where('type', '=', 'image.discarded')
    .orderBy('occurredAt')
    .orderBy('id')
    .execute();
const keyOf = (event: OutboxEventRow) => (event.payload as { key: string }).key;

describe('F1. PUT photo num produto sem foto', () => {
  it('200 com a photoUrl; version +1; a final existe e a temporária não; sem evento', async () => {
    const s = await setup();
    const before = await coca(s);
    expect(before.photoUrl).toBeNull();
    const key = s.stage('photo-800.webp');

    const res = await putPhoto(s, before.id, key);

    expect(res.status).toBe(200);
    const body = await parseProduct(res);
    expect(body.photoUrl).toMatch(photoUrl(s.tenantId));
    expect(body.version).toBe(before.version + 1);
    expect(body.name).toBe(before.name);
    const finalKey = body.photoUrl!.replace('/img/', '');
    expect(s.exists(finalKey)).toBe(true);
    expect(s.exists(key)).toBe(false);
    expect(await discardedFor(s.tenantId)).toEqual([]);
  });

  it('produto inativo aceita a foto', async () => {
    const s = await setup();
    const { id, version } = await coca(s);
    const off = await s.send('PATCH', `/staff/products/products/${id}`, { version, active: false });
    expect(off.status).toBe(200);
    expect((await putPhoto(s, id, s.stage('photo-800.webp'))).status).toBe(200);
  });
});

describe('F2. trocar, remover e remover de novo', () => {
  it('um image.discarded por troca e por remoção; o segundo DELETE não muda nada', async () => {
    const s = await setup();
    const { id } = await coca(s);
    const first = await parseProduct(await putPhoto(s, id, s.stage('photo-800.webp')));
    const second = await parseProduct(await putPhoto(s, id, s.stage('photo-800.webp')));
    const firstKey = first.photoUrl!.replace('/img/', '');
    const secondKey = second.photoUrl!.replace('/img/', '');
    expect(secondKey).not.toBe(firstKey);
    expect((await discardedFor(s.tenantId)).map(keyOf)).toEqual([firstKey]);

    const removed = await deletePhoto(s, id);
    expect(removed.status).toBe(200);
    const afterRemove = await parseProduct(removed);
    expect(afterRemove.photoUrl).toBeNull();
    expect(afterRemove.version).toBe(second.version + 1);
    const events = await discardedFor(s.tenantId);
    expect(events.map(keyOf)).toEqual([firstKey, secondKey]);
    expect(events.every((e) => e.aggregateType === 'product' && e.aggregateId === id)).toBe(true);

    const again = await deletePhoto(s, id);
    expect(again.status).toBe(200);
    expect(await parseProduct(again)).toEqual(afterRemove);
    expect(await discardedFor(s.tenantId)).toHaveLength(2);

    const { logger } = captureLogger();
    await runSweep({
      clock: s.clock,
      logger,
      handlers: createHandlers(logger, s.clock, s.storage),
    });
    expect([firstKey, secondKey].map(s.exists)).toEqual([false, false]);
  });

  it('DELETE num produto que nunca teve foto: 200, sem mudança e sem evento', async () => {
    const s = await setup();
    const before = await coca(s);
    const res = await deletePhoto(s, before.id);
    expect(res.status).toBe(200);
    expect(await parseProduct(res)).toEqual(before);
    expect(await discardedFor(s.tenantId)).toEqual([]);
  });
});

describe('F4 (I8, V5). produto de outro tenant', () => {
  it('404; a temporária continua lá e nenhuma final foi criada', async () => {
    const a = await setup();
    const b = await productStaffSetup();
    const foreign = staffProductOf(await fullProductCatalogOf(b.tenantId), 'Coca-Cola');
    const key = a.stage('photo-800.webp');

    const res = await putPhoto(a, foreign.id, key);

    expect(res.status).toBe(404);
    expect(await errorCode(res)).toBe('not_found');
    expect(a.exists(key)).toBe(true);
    expect(a.finals(a.tenantId)).toEqual([]);
    expect(a.finals(b.tenantId)).toEqual([]);
    expect(staffProductOf(await fullProductCatalogOf(b.tenantId), 'Coca-Cola')).toEqual(foreign);
  });
});

describe('F5 (I3, I4). medida e formato', () => {
  it('WebP de 512 × 512: image_dimensions_invalid; PNG: image_format_invalid; o produto não muda', async () => {
    const s = await setup();
    const before = await coca(s);

    const small = await putPhoto(s, before.id, s.stage('logo-512.webp'));
    expect(small.status).toBe(422);
    expect(await errorCode(small)).toBe('image_dimensions_invalid');

    const png = await putPhoto(s, before.id, s.stage('logo-512.png'));
    expect(png.status).toBe(422);
    expect(await errorCode(png)).toBe('image_format_invalid');

    expect(await coca(s)).toEqual(before);
    expect(s.finals(s.tenantId)).toEqual([]);
  });
});

describe('F6 (I2). temporária de outro tenant', () => {
  it('404, e o produto não muda', async () => {
    const s = await setup();
    const before = await coca(s);
    const res = await putPhoto(s, before.id, s.stage('photo-800.webp', newId()));
    expect(res.status).toBe(404);
    expect(await coca(s)).toEqual(before);
  });
});

describe('F7. os catálogos depois da foto', () => {
  it('o produto com foto traz a photoUrl da resposta; os outros, null', async () => {
    const s = await setup();
    const { id } = await coca(s);
    const { photoUrl: url } = await parseProduct(await putPhoto(s, id, s.stage('photo-800.webp')));
    expect(url).not.toBeNull();

    const staff = StaffProductCatalog.parse(
      await (await s.send('GET', '/staff/products/catalog')).json(),
    );
    expect(staff.products.map((p) => [p.name, p.photoUrl])).toEqual([
      ['Coca-Cola', url],
      ['Guaraná', null],
      ['Pudim', null],
    ]);

    const publicCatalog = await catalogOf(s.host);
    expect(productOf(publicCatalog, 'Coca-Cola').photoUrl).toBe(url);
    expect(productOf(publicCatalog, 'Guaraná').photoUrl).toBeNull();
    expect(productOf(publicCatalog, 'Pudim').photoUrl).toBeNull();
  });
});
