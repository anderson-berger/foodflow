// C1 a C4 (spec 007, I2 a I6).
import { describe, expect, it } from 'vitest';
import { newId } from '../../ids.js';
import { confirmUpload } from '../confirm-upload.js';
import { diskStorage, fixture, incoming } from './helpers.js';

const tenantId = newId();

async function codeOf(promise: Promise<unknown>): Promise<unknown> {
  return promise.then(
    () => 'sem erro',
    (err: { code?: string }) => err.code,
  );
}

describe('C1 (V1). formato', () => {
  it('PNG enviado como image/webp: image_format_invalid e a temporária some', async () => {
    const { storage, put, exists } = diskStorage();
    const key = incoming(tenantId);
    put(key, fixture('logo-512.png'));
    expect(await codeOf(confirmUpload(storage, { tenantId, key, kind: 'logo' }))).toBe(
      'image_format_invalid',
    );
    expect(exists(key)).toBe(false);
  });
});

describe('C2. medidas', () => {
  it('WebP 513 × 512 como logo: image_dimensions_invalid e a temporária some', async () => {
    const { storage, put, exists } = diskStorage();
    const key = incoming(tenantId);
    put(key, fixture('logo-513.webp'));
    expect(await codeOf(confirmUpload(storage, { tenantId, key, kind: 'logo' }))).toBe(
      'image_dimensions_invalid',
    );
    expect(exists(key)).toBe(false);
  });
});

describe('C3. chave final', () => {
  it('WebP 512 × 512 como logo', async () => {
    const { storage, put, exists, read } = diskStorage();
    const key = incoming(tenantId);
    put(key, fixture('logo-512.webp'));
    const final = await confirmUpload(storage, { tenantId, key, kind: 'logo' });
    expect(final).toMatch(new RegExp(`^t/${tenantId}/logo/[0-9a-f-]{36}\\.webp$`));
    expect(read(final)).toEqual(fixture('logo-512.webp'));
    expect(exists(key)).toBe(false);
  });

  it('JPEG 1600 × 600 com chave .webp como cover: a extensão segue os bytes', async () => {
    const { storage, put, exists, read } = diskStorage();
    const key = incoming(tenantId, 'webp');
    put(key, fixture('cover-1600.jpg'));
    const final = await confirmUpload(storage, { tenantId, key, kind: 'cover' });
    expect(final).toMatch(new RegExp(`^t/${tenantId}/cover/[0-9a-f-]{36}\\.jpg$`));
    expect(read(final)).toEqual(fixture('cover-1600.jpg'));
    expect(exists(key)).toBe(false);
  });
});

describe('C4 (I2). chave que não é da temporária do tenant', () => {
  it('outro tenant, chave final, ../ e temporária inexistente: not_found, nada apagado', async () => {
    const { storage, put, exists } = diskStorage();
    const other = newId();
    const foreign = incoming(other);
    const final = `t/${tenantId}/logo/${newId()}.webp`;
    const traversal = `t/${tenantId}/incoming/../../${other}/incoming/${newId()}.webp`;
    put(foreign, fixture('logo-512.webp'));
    put(final, fixture('logo-512.webp'));
    for (const key of [foreign, final, traversal, incoming(tenantId)]) {
      expect(await codeOf(confirmUpload(storage, { tenantId, key, kind: 'logo' }))).toBe(
        'not_found',
      );
    }
    expect(exists(foreign)).toBe(true);
    expect(exists(final)).toBe(true);
  });
});
