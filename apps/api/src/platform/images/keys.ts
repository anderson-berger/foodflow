// Formato e montagem das chaves de imagem (ADR-003). A mesma forma dos check do banco.
import type { ImageKind } from '@foodflow/contracts';
import { newId } from '../ids.js';
import type { ImageContentType } from './image-storage.js';

export const IMAGE_KEY =
  /^t\/[0-9a-f-]{36}\/(incoming|logo|cover|photo)\/[0-9a-f-]{36}\.(webp|jpg)$/;

export type ImageFormat = 'webp' | 'jpeg';

const EXTENSION: Record<ImageFormat, 'webp' | 'jpg'> = { webp: 'webp', jpeg: 'jpg' };

export const imageContentType = (format: ImageFormat): ImageContentType =>
  format === 'webp' ? 'image/webp' : 'image/jpeg';

export function incomingKey(tenantId: string, contentType: ImageContentType): string {
  const ext = contentType === 'image/webp' ? 'webp' : 'jpg';
  return `t/${tenantId}/incoming/${newId()}.${ext}`;
}

export function finalKey(tenantId: string, kind: ImageKind, format: ImageFormat): string {
  return `t/${tenantId}/${kind}/${newId()}.${EXTENSION[format]}`;
}

/** A URL pública da imagem, a mesma do CloudFront (decisão 120). */
export const imageUrl = (key: string): string => `/img/${key}`;

/** Os adaptadores chamam antes de tocar no disco ou no S3: é isto que impede o `../`. */
export function assertImageKey(key: string): void {
  if (!IMAGE_KEY.test(key)) throw new Error('Chave de imagem inválida');
}
