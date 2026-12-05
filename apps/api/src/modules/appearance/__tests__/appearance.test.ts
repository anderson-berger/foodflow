// P1 a P9, P11 e P12 (tarefa aparencia/api; spec 007, I2 a I7, V2, V3b, V4, V6).
import { DEFAULT_THEME, PublicStore } from '@foodflow/contracts';
import { describe, expect, it, vi } from 'vitest';
import { createTenant } from '../../../../test/factories.js';
import { captureLogger } from '../../../../test/http.js';
import { errorCode } from '../../../platform/auth/__tests__/helpers.js';
import { tenantDomainsRepo } from '../../../platform/db/global-repos/tenant-domains.repo.js';
import { getDb } from '../../../platform/db/kysely.js';
import { withTenant } from '../../../platform/db/with-tenant.js';
import { newId } from '../../../platform/ids.js';
import { imageDiscarded } from '../../../platform/images/image-discarded.js';
import { createHandlers } from '../../../platform/outbox/handlers.js';
import { runSweep } from '../../../platform/outbox/sweep.js';
import { useWorkerQueue, workerClock } from '../../../platform/outbox/__tests__/helpers.js';
import type { OutboxEventRow } from '../../../platform/outbox/outbox.repo.js';
import { appearanceSetup, fixture, parseAppearance } from './fixtures.js';

// Cada login roda o scrypt de verdade, que é lento de propósito.
vi.setConfig({ testTimeout: 30_000 });
useWorkerQueue();

const setup = () => appearanceSetup(workerClock());
type Setup = Awaited<ReturnType<typeof setup>>;

const rowOf = (tenantId: string) =>
  withTenant({ tenantId, accountId: null }, (tx) =>
    tx
      .selectFrom('tenantAppearance')
      .selectAll()
      .where('tenantId', '=', tenantId)
      .executeTakeFirst(),
  );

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

async function publicStore(s: Setup) {
  const host = `${newId()}.loja.localhost`;
  await tenantDomainsRepo.insert({ host, tenantId: s.tenantId, kind: 'platform' });
  const res = await s.app.app.request(`/api/public/stores/by-host/${host}`);
  expect(res.status).toBe(200);
  return { raw: (await res.json()) as Record<string, unknown>, host };
}

const THEME = { ...DEFAULT_THEME, primaryColor: 'anil' as const };

describe('P1 (V6). sem linha', () => {
  it('GET e PublicStore devolvem o tema padrão, sem imagens', async () => {
    const s = await setup();
    const res = await s.send('GET', '/staff/appearance');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      theme: DEFAULT_THEME,
      logoUrl: null,
      coverUrl: null,
      version: 0,
    });
    const { raw } = await publicStore(s);
    expect(raw.appearance).toEqual({ theme: DEFAULT_THEME, logoUrl: null, coverUrl: null });
    expect(await rowOf(s.tenantId)).toBeUndefined();
  });
});

describe('P2. PUT theme e a versão', () => {
  it('0 cria; 0 de novo, 409; 1 atualiza; 1 de novo, 409', async () => {
    const s = await setup();
    const put = (version: number) =>
      s.send('PUT', '/staff/appearance/theme', { ...THEME, version });

    const first = await put(0);
    expect(first.status).toBe(200);
    expect(await parseAppearance(first)).toMatchObject({ theme: THEME, version: 1 });

    const again = await put(0);
    expect(again.status).toBe(409);
    expect(await errorCode(again)).toBe('version_conflict');

    const second = await put(1);
    expect(second.status).toBe(200);
    expect((await parseAppearance(second)).version).toBe(2);

    expect((await put(1)).status).toBe(409);
  });
});

describe('P3. cor fora da lista', () => {
  it('400', async () => {
    const s = await setup();
    const res = await s.send('PUT', '/staff/appearance/theme', {
      ...DEFAULT_THEME,
      primaryColor: 'rosa-choque',
      version: 0,
    });
    expect(res.status).toBe(400);
    expect(await rowOf(s.tenantId)).toBeUndefined();
  });
});

describe('P4. PUT logo sem linha', () => {
  it('cria a linha com o tema padrão; a final existe e a temporária não; sem evento', async () => {
    const s = await setup();
    const key = s.stage('logo-512.webp');
    const res = await s.send('PUT', '/staff/appearance/logo', { key });
    expect(res.status).toBe(200);
    const body = await parseAppearance(res);
    expect(body.logoUrl).toMatch(new RegExp(`^/img/t/${s.tenantId}/logo/[0-9a-f-]{36}\\.webp$`));
    expect(body).toMatchObject({ theme: DEFAULT_THEME, coverUrl: null, version: 1 });

    const row = await rowOf(s.tenantId);
    expect(row).toMatchObject({ primaryColor: 'manjericao', version: 1, coverKey: null });
    expect(body.logoUrl).toBe(`/img/${row!.logoKey}`);
    expect(s.exists(row!.logoKey!)).toBe(true);
    expect(s.exists(key)).toBe(false);
    expect(await discardedFor(s.tenantId)).toEqual([]);
  });
});

describe('P5 (V4). trocar o logo três vezes', () => {
  it('dois image.discarded; a varredura deixa só a terceira; o handler repete sem falhar', async () => {
    const s = await setup();
    const keys: string[] = [];
    for (let i = 0; i < 3; i++) {
      const res = await s.send('PUT', '/staff/appearance/logo', { key: s.stage('logo-512.webp') });
      expect(res.status).toBe(200);
      keys.push((await rowOf(s.tenantId))!.logoKey!);
    }
    expect(new Set(keys).size).toBe(3);

    const events = await discardedFor(s.tenantId);
    expect(events.map(keyOf)).toEqual([keys[0], keys[1]]);
    expect(events.every((e) => e.aggregateId === s.tenantId)).toBe(true);

    const { logger } = captureLogger();
    await runSweep({
      clock: s.clock,
      logger,
      handlers: createHandlers(logger, s.clock, s.storage),
    });
    expect(keys.map(s.exists)).toEqual([false, false, true]);

    const handler = imageDiscarded(s.storage);
    for (const event of await discardedFor(s.tenantId)) {
      await withTenant({ tenantId: s.tenantId, accountId: null }, (tx) => handler(tx, event));
    }
    expect(s.exists(keys[2]!)).toBe(true);
  });
});

describe('P6 (V2). medidas', () => {
  it('logo 513 × 512 e capa com o logo de 512 × 512: 422, a temporária some, a linha não muda', async () => {
    const s = await setup();
    const wide = s.stage('logo-513.webp');
    const res = await s.send('PUT', '/staff/appearance/logo', { key: wide });
    expect(res.status).toBe(422);
    expect(await errorCode(res)).toBe('image_dimensions_invalid');
    expect(s.exists(wide)).toBe(false);

    const square = s.stage('logo-512.webp');
    const cover = await s.send('PUT', '/staff/appearance/cover', { key: square });
    expect(cover.status).toBe(422);
    expect(await errorCode(cover)).toBe('image_dimensions_invalid');
    expect(s.exists(square)).toBe(false);

    expect(await rowOf(s.tenantId)).toBeUndefined();
  });
});

describe('P7 (V3b). chave que não é uma temporária do tenant', () => {
  it('de outro tenant, final do próprio tenant e inexistente: 404, nada apagado, linha igual', async () => {
    const s = await setup();
    const otherTenant = (await createTenant()).id;
    const foreign = s.stage('logo-512.webp', otherTenant);

    await s.send('PUT', '/staff/appearance/logo', { key: s.stage('logo-512.webp') });
    const before = await rowOf(s.tenantId);
    const final = before!.logoKey!;

    for (const key of [foreign, final, `t/${s.tenantId}/incoming/${newId()}.webp`]) {
      const res = await s.send('PUT', '/staff/appearance/logo', { key });
      expect({ key, status: res.status }).toEqual({ key, status: 404 });
    }
    expect(s.exists(foreign)).toBe(true);
    expect(s.exists(final)).toBe(true);
    expect(await rowOf(s.tenantId)).toEqual(before);
  });
});

describe('P8. DELETE', () => {
  it('capa: remove e descarta; de novo, nada muda; logo sem linha, padrão sem criar linha', async () => {
    const s = await setup();
    await s.send('PUT', '/staff/appearance/cover', { key: s.stage('cover-1600.jpg') });
    const withCover = (await rowOf(s.tenantId))!;
    expect(withCover.coverKey).toMatch(/\.jpg$/);

    const del = await s.send('DELETE', '/staff/appearance/cover');
    expect(del.status).toBe(200);
    expect(await parseAppearance(del)).toMatchObject({
      coverUrl: null,
      version: withCover.version + 1,
    });
    const events = await discardedFor(s.tenantId);
    expect(events.map(keyOf)).toEqual([withCover.coverKey]);
    const after = await rowOf(s.tenantId);

    const again = await s.send('DELETE', '/staff/appearance/cover');
    expect(again.status).toBe(200);
    expect((await parseAppearance(again)).version).toBe(withCover.version + 1);
    expect(await rowOf(s.tenantId)).toEqual(after);
    expect(await discardedFor(s.tenantId)).toHaveLength(1);

    const empty = await setup();
    const res = await empty.send('DELETE', '/staff/appearance/logo');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      theme: DEFAULT_THEME,
      logoUrl: null,
      coverUrl: null,
      version: 0,
    });
    expect(await rowOf(empty.tenantId)).toBeUndefined();
    expect(await discardedFor(empty.tenantId)).toEqual([]);
  });
});

describe('P9. PublicStore depois de P4', () => {
  it('appearance.logoUrl igual ao do GET e sem version', async () => {
    const s = await setup();
    await s.send('PUT', '/staff/appearance/theme', { ...THEME, version: 0 });
    await s.send('PUT', '/staff/appearance/logo', { key: s.stage('logo-512.webp') });
    const mine = await parseAppearance(await s.send('GET', '/staff/appearance'));

    const { raw } = await publicStore(s);
    expect(PublicStore.parse(raw).appearance).toEqual({
      theme: THEME,
      logoUrl: mine.logoUrl,
      coverUrl: null,
    });
    expect(Object.keys(raw.appearance as object)).not.toContain('version');
    expect(mine.logoUrl).not.toBeNull();
  });
});

describe('P11. isolamento', () => {
  it('o tema do tenant A não aparece para o B', async () => {
    const a = await setup();
    const b = await setup();
    await a.send('PUT', '/staff/appearance/theme', { ...THEME, version: 0 });
    expect(await parseAppearance(await a.send('GET', '/staff/appearance'))).toMatchObject({
      theme: THEME,
    });
    expect(await parseAppearance(await b.send('GET', '/staff/appearance'))).toEqual({
      theme: DEFAULT_THEME,
      logoUrl: null,
      coverUrl: null,
      version: 0,
    });
    expect((await publicStore(b)).raw.appearance).toMatchObject({ theme: DEFAULT_THEME });
  });
});

describe('P12. handler com chave de outro tenant', () => {
  it('lança erro e o arquivo continua no storage', async () => {
    const s = await setup();
    const otherTenant = (await createTenant()).id;
    const key = `t/${otherTenant}/logo/${newId()}.webp`;
    s.put(key, fixture('logo-512.webp'));

    const handler = imageDiscarded(s.storage);
    const event = { tenantId: s.tenantId, payload: { key } } as unknown as OutboxEventRow;
    await expect(
      withTenant({ tenantId: s.tenantId, accountId: null }, (tx) => handler(tx, event)),
    ).rejects.toThrow();
    expect(s.exists(key)).toBe(true);
  });
});
