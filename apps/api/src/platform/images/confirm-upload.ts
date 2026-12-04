// Confirmação do envio (spec 007, I2 a I6): confere a temporária e a copia para a chave final.
import { IMAGE_SIZES, type ImageKind } from '@foodflow/contracts';
import { AppError } from '../http/errors.js';
import { readImageHeader } from './image-header.js';
import type { ImageStorage } from './image-storage.js';
import { IMAGE_KEY, finalKey, imageContentType } from './keys.js';

const HEAD_BYTES = 65_536;
export const IMAGE_CACHE_CONTROL = 'public, max-age=31536000, immutable';

/** Devolve a chave final. Gravar no banco e o image.discarded da antiga ficam com quem chama (I7). */
export async function confirmUpload(
  storage: ImageStorage,
  input: { tenantId: string; key: string; kind: ImageKind },
): Promise<string> {
  const { tenantId, key, kind } = input;
  // I2: a temporária é do próprio tenant.
  if (!IMAGE_KEY.test(key) || !key.startsWith(`t/${tenantId}/incoming/`)) {
    throw new AppError('not_found');
  }
  const head = await storage.readHead(key, HEAD_BYTES);
  if (head === null) throw new AppError('not_found');

  // I3 e I4; em qualquer falha a temporária é apagada (I5).
  const header = readImageHeader(head);
  if (header === null) {
    await storage.delete(key);
    throw new AppError('image_format_invalid');
  }
  const expected = IMAGE_SIZES[kind];
  if (header.width !== expected.width || header.height !== expected.height) {
    await storage.delete(key);
    throw new AppError('image_dimensions_invalid');
  }

  // I6: o Content-Type vem do formato detectado, e a extensão também.
  const to = finalKey(tenantId, kind, header.format);
  await storage.copy(key, to, {
    contentType: imageContentType(header.format),
    cacheControl: IMAGE_CACHE_CONTROL,
  });
  await storage.delete(key);
  return to;
}
