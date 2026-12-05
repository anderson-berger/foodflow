// Fixtures reais (ImageMagick) e um storage de disco num diretório temporário.
import { mkdtempSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fakeClock } from '../../../../test/http.js';
import { newId } from '../../ids.js';
import { DiskImageStorage } from '../disk-storage.js';

export const fixture = (name: string): Uint8Array =>
  new Uint8Array(readFileSync(new URL(`./fixtures/${name}`, import.meta.url)));

export function diskStorage(clock = fakeClock()) {
  const dir = mkdtempSync(join(tmpdir(), 'foodflow-img-'));
  const storage = new DiskImageStorage({ dir, secret: 'segredo-de-teste', clock });
  return {
    dir,
    clock,
    storage,
    /** Grava os bytes direto no disco, como se o envio tivesse acontecido. */
    put: (key: string, bytes: Uint8Array) => {
      const file = join(dir, key);
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, bytes);
    },
    exists: (key: string) => existsSync(join(dir, key)),
    read: (key: string) => new Uint8Array(readFileSync(join(dir, key))),
  };
}

export const incoming = (tenantId: string, ext: 'webp' | 'jpg' = 'webp') =>
  `t/${tenantId}/incoming/${newId()}.${ext}`;
