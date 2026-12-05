// Adaptador de disco: dev, teste e e2e (ADR-003). Faz também o papel do S3 no envio assinado.
import { createHmac, timingSafeEqual } from 'node:crypto';
import { copyFile, mkdir, open, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { IMAGE_MAX_BYTES, type ImageUploadTicket } from '@foodflow/contracts';
import type { Clock } from '../clock.js';
import { AppError } from '../http/errors.js';
import type { ImageContentType, ImageStorage } from './image-storage.js';
import { IMAGE_KEY, assertImageKey } from './keys.js';

/** Resolvido pelo arquivo, e não pelo cwd: o e2e sobe a API da raiz. */
export const DEFAULT_IMAGE_DIR = fileURLToPath(new URL('../../../.uploads', import.meta.url));

export const DEV_UPLOAD_URL = '/api/dev/uploads';

const FINAL_KEY = /^t\/[^/]+\/(logo|cover|photo)\//;

const CONTENT_TYPE_BY_EXTENSION = { webp: 'image/webp', jpg: 'image/jpeg' } as const;

export interface DiskImageStorageOptions {
  dir: string;
  secret: string | Uint8Array;
  clock: Clock;
}

/** O que o `GET /dev/img/*` precisa para responder. */
export interface FinalImage {
  bytes: Uint8Array;
  contentType: string;
}

export class DiskImageStorage implements ImageStorage {
  private readonly dir: string;
  private readonly secret: string | Uint8Array;
  private readonly clock: Clock;

  constructor({ dir, secret, clock }: DiskImageStorageOptions) {
    this.dir = dir;
    this.secret = secret;
    this.clock = clock;
  }

  private path(key: string): string {
    assertImageKey(key);
    return join(this.dir, key);
  }

  private sign(key: string, contentType: string, maxBytes: number, expires: string): string {
    return createHmac('sha256', this.secret)
      .update(`${key}\n${contentType}\n${maxBytes}\n${expires}`)
      .digest('hex');
  }

  // async: a chave recusada vira Promise rejeitada, como no S3.
  // eslint-disable-next-line @typescript-eslint/require-await
  async signUpload(input: {
    key: string;
    contentType: ImageContentType;
    maxBytes: number;
    expiresInSeconds: number;
  }): Promise<ImageUploadTicket> {
    assertImageKey(input.key);
    // O adaptador só confere com o valor que assinou: o do contrato.
    if (input.maxBytes !== IMAGE_MAX_BYTES) {
      throw new Error('maxBytes diferente de IMAGE_MAX_BYTES');
    }
    const expires = String(this.clock.now().getTime() + input.expiresInSeconds * 1000);
    const signature = this.sign(input.key, input.contentType, IMAGE_MAX_BYTES, expires);
    return {
      key: input.key,
      url: DEV_UPLOAD_URL,
      fields: { key: input.key, 'Content-Type': input.contentType, expires, signature },
    };
  }

  /** Faz o papel do S3: confere tudo antes de gravar (V3). */
  async acceptUpload(fields: Record<string, string | undefined>, file: File): Promise<void> {
    const { key, 'Content-Type': contentType, expires, signature } = fields;
    if (!key || !contentType || !expires || !signature) throw new AppError('forbidden');
    if (!IMAGE_KEY.test(key)) throw new AppError('forbidden');
    const expected = Buffer.from(this.sign(key, contentType, IMAGE_MAX_BYTES, expires));
    const given = Buffer.from(signature);
    if (expected.length !== given.length || !timingSafeEqual(expected, given)) {
      throw new AppError('forbidden');
    }
    const expiresAt = Number(expires);
    if (!Number.isFinite(expiresAt) || this.clock.now().getTime() >= expiresAt) {
      throw new AppError('forbidden');
    }
    if (file.type !== contentType) throw new AppError('forbidden');
    if (file.size < 1 || file.size > IMAGE_MAX_BYTES) {
      throw new AppError('validation_failed', [{ path: 'file', issue: 'size' }]);
    }
    const target = this.path(key);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, new Uint8Array(await file.arrayBuffer()));
  }

  async readHead(key: string, bytes: number): Promise<Uint8Array | null> {
    const target = this.path(key);
    let handle;
    try {
      handle = await open(target, 'r');
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') return null;
      throw err;
    }
    try {
      const buffer = new Uint8Array(bytes);
      const { bytesRead } = await handle.read(buffer, 0, bytes, 0);
      return buffer.subarray(0, bytesRead);
    } finally {
      await handle.close();
    }
  }

  async copy(from: string, to: string): Promise<void> {
    const source = this.path(from);
    const target = this.path(to);
    await mkdir(dirname(target), { recursive: true });
    await copyFile(source, target);
  }

  async delete(key: string): Promise<void> {
    await rm(this.path(key), { force: true });
  }

  /** Só chave final: uma temporária nunca é servida. */
  async readFinal(key: string): Promise<FinalImage | null> {
    if (!IMAGE_KEY.test(key) || !FINAL_KEY.test(key)) return null;
    let bytes: Buffer;
    try {
      bytes = await readFile(join(this.dir, key));
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') return null;
      throw err;
    }
    const extension = key.endsWith('.webp') ? 'webp' : 'jpg';
    return { bytes, contentType: CONTENT_TYPE_BY_EXTENSION[extension] };
  }
}

/** I5: no disco, as temporárias que ninguém confirmou saem no dev:seed. As finais ficam. */
export async function clearIncomingImages(dir: string): Promise<void> {
  let tenants: string[];
  try {
    tenants = await readdir(join(dir, 't'));
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return;
    throw err;
  }
  for (const tenant of tenants) {
    await rm(join(dir, 't', tenant, 'incoming'), { recursive: true, force: true });
  }
}
