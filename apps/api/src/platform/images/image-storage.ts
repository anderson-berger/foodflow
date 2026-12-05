// Onde a imagem mora (ADR-003, decisão 119). Disco em dev, teste e e2e; S3 em stage e prod.
import type { IMAGE_CONTENT_TYPES, ImageUploadTicket } from '@foodflow/contracts';

export type ImageContentType = (typeof IMAGE_CONTENT_TYPES)[number];

export interface ImageStorage {
  /** I1: só a chave, o Content-Type, de 1 a maxBytes bytes, por expiresInSeconds. */
  signUpload(input: {
    key: string;
    contentType: ImageContentType;
    maxBytes: number;
    expiresInSeconds: number;
  }): Promise<ImageUploadTicket>;
  /** Os primeiros `bytes` bytes do objeto; null se ele não existe. */
  readHead(key: string, bytes: number): Promise<Uint8Array | null>;
  /** I6: a cópia leva o Content-Type e o Cache-Control dados. */
  copy(
    from: string,
    to: string,
    meta: { contentType: string; cacheControl: string },
  ): Promise<void>;
  /** Apagar o que não existe não é erro (o handler é idempotente). */
  delete(key: string): Promise<void>;
}
