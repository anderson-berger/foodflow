// Adaptador S3: stage e prod (ADR-003). O S3 de verdade só roda no stage: o teste confere
// os comandos e a política, não a AWS.
import {
  CopyObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  type S3Client,
} from '@aws-sdk/client-s3';
import { createPresignedPost } from '@aws-sdk/s3-presigned-post';
import type { ImageUploadTicket } from '@foodflow/contracts';
import type { ImageContentType, ImageStorage } from './image-storage.js';
import { assertImageKey } from './keys.js';

export interface S3ImageStorageOptions {
  bucket: string;
  /** Só o send: o teste passa um falso, no molde do LambdaWorkerTrigger. */
  client: Pick<S3Client, 'send'>;
  /** O createPresignedPost pede um S3Client completo. Sem ele, usa o `client`. */
  presignClient?: S3Client;
}

export class S3ImageStorage implements ImageStorage {
  private readonly bucket: string;
  private readonly client: Pick<S3Client, 'send'>;
  private readonly presignClient: S3Client;

  constructor({ bucket, client, presignClient }: S3ImageStorageOptions) {
    this.bucket = bucket;
    this.client = client;
    this.presignClient = presignClient ?? (client as S3Client);
  }

  async signUpload(input: {
    key: string;
    contentType: ImageContentType;
    maxBytes: number;
    expiresInSeconds: number;
  }): Promise<ImageUploadTicket> {
    assertImageKey(input.key);
    const { url, fields } = await createPresignedPost(this.presignClient, {
      Bucket: this.bucket,
      Key: input.key,
      Fields: { 'Content-Type': input.contentType },
      Conditions: [
        ['content-length-range', 1, input.maxBytes],
        ['eq', '$Content-Type', input.contentType],
      ],
      Expires: input.expiresInSeconds,
    });
    return { key: input.key, url, fields };
  }

  async readHead(key: string, bytes: number): Promise<Uint8Array | null> {
    assertImageKey(key);
    try {
      const out = await this.client.send(
        new GetObjectCommand({ Bucket: this.bucket, Key: key, Range: `bytes=0-${bytes - 1}` }),
      );
      return (await out.Body?.transformToByteArray()) ?? null;
    } catch (err) {
      if ((err as { name?: string }).name === 'NoSuchKey') return null;
      throw err;
    }
  }

  async copy(
    from: string,
    to: string,
    meta: { contentType: string; cacheControl: string },
  ): Promise<void> {
    assertImageKey(from);
    assertImageKey(to);
    await this.client.send(
      new CopyObjectCommand({
        Bucket: this.bucket,
        Key: to,
        CopySource: `${this.bucket}/${from}`,
        MetadataDirective: 'REPLACE',
        ContentType: meta.contentType,
        CacheControl: meta.cacheControl,
      }),
    );
  }

  async delete(key: string): Promise<void> {
    assertImageKey(key);
    await this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }));
  }
}
