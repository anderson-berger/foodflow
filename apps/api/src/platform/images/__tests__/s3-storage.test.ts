// S1 a S3 (spec 007, ADR-003): o S3 falso confere os comandos e a política, não a AWS.
import {
  CopyObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { IMAGE_MAX_BYTES } from '@foodflow/contracts';
import { describe, expect, it, vi } from 'vitest';
import { newId } from '../../ids.js';
import { readdirSync } from 'node:fs';
import { S3ImageStorage } from '../s3-storage.js';
import type { ImageStorage } from '../image-storage.js';
import { diskStorage } from './helpers.js';

const tenantId = newId();
const key = `t/${tenantId}/incoming/${newId()}.webp`;
const finalKey = `t/${tenantId}/logo/${newId()}.webp`;

function fakeS3(result: unknown = {}) {
  const send = vi.fn<(command: unknown) => Promise<unknown>>(() => Promise.resolve(result));
  return {
    send,
    storage: new S3ImageStorage({ bucket: 'bucket-teste', client: { send } as never }),
  };
}

describe('S1. política da URL assinada', () => {
  it('content-length-range, eq do Content-Type e 5 min de validade', async () => {
    const client = new S3Client({
      region: 'sa-east-1',
      credentials: { accessKeyId: 'AKIAFAKE', secretAccessKey: 'segredo-falso' },
    });
    const storage = new S3ImageStorage({ bucket: 'bucket-teste', client, presignClient: client });
    const before = Date.now();
    const ticket = await storage.signUpload({
      key,
      contentType: 'image/webp',
      maxBytes: IMAGE_MAX_BYTES,
      expiresInSeconds: 300,
    });
    expect(ticket.key).toBe(key);
    expect(ticket.fields).toMatchObject({ key, 'Content-Type': 'image/webp' });
    const policy = JSON.parse(Buffer.from(ticket.fields['Policy']!, 'base64').toString()) as {
      expiration: string;
      conditions: unknown[];
    };
    expect(policy.conditions).toContainEqual(['content-length-range', 1, 1_048_576]);
    expect(policy.conditions).toContainEqual(['eq', '$Content-Type', 'image/webp']);
    const seconds = (new Date(policy.expiration).getTime() - before) / 1000;
    expect(seconds).toBeGreaterThan(295);
    expect(seconds).toBeLessThanOrEqual(301);
  });
});

describe('S2. comandos', () => {
  it('readHead pede só o começo e devolve os bytes', async () => {
    const { send, storage } = fakeS3({
      Body: { transformToByteArray: () => Promise.resolve(new Uint8Array([1, 2, 3])) },
    });
    await expect(storage.readHead(key, 65_536)).resolves.toEqual(new Uint8Array([1, 2, 3]));
    const command = send.mock.calls[0]![0] as GetObjectCommand;
    expect(command).toBeInstanceOf(GetObjectCommand);
    expect(command.input).toEqual({ Bucket: 'bucket-teste', Key: key, Range: 'bytes=0-65535' });
  });

  it('readHead: NoSuchKey vira null', async () => {
    const send = vi.fn(() => Promise.reject(Object.assign(new Error('x'), { name: 'NoSuchKey' })));
    const storage = new S3ImageStorage({ bucket: 'b', client: { send } as never });
    await expect(storage.readHead(key, 10)).resolves.toBeNull();
  });

  it('copy troca os metadados', async () => {
    const { send, storage } = fakeS3();
    await storage.copy(key, finalKey, { contentType: 'image/webp', cacheControl: 'public' });
    const command = send.mock.calls[0]![0] as CopyObjectCommand;
    expect(command).toBeInstanceOf(CopyObjectCommand);
    expect(command.input).toEqual({
      Bucket: 'bucket-teste',
      Key: finalKey,
      CopySource: `bucket-teste/${key}`,
      MetadataDirective: 'REPLACE',
      ContentType: 'image/webp',
      CacheControl: 'public',
    });
  });

  it('delete', async () => {
    const { send, storage } = fakeS3();
    await storage.delete(key);
    const command = send.mock.calls[0]![0] as DeleteObjectCommand;
    expect(command).toBeInstanceOf(DeleteObjectCommand);
    expect(command.input).toEqual({ Bucket: 'bucket-teste', Key: key });
  });
});

describe('S3. chave fora de IMAGE_KEY', () => {
  const bad = ['../x.webp', `t/${tenantId}/incoming/../../x.webp`, 'qualquer', `${key}x`, ''];
  const meta = { contentType: 'image/webp', cacheControl: 'x' };
  const ticket = {
    contentType: 'image/webp' as const,
    maxBytes: IMAGE_MAX_BYTES,
    expiresInSeconds: 300,
  };

  it.each(bad)('S3: %j não chama o send', async (badKey) => {
    const { send, storage } = fakeS3();
    await expect(storage.readHead(badKey, 1)).rejects.toThrow();
    await expect(storage.copy(badKey, finalKey, meta)).rejects.toThrow();
    await expect(storage.copy(key, badKey, meta)).rejects.toThrow();
    await expect(storage.delete(badKey)).rejects.toThrow();
    await expect(storage.signUpload({ key: badKey, ...ticket })).rejects.toThrow();
    expect(send).not.toHaveBeenCalled();
  });

  it.each(bad)('disco: %j não toca no disco', async (badKey) => {
    const { dir, storage: disk } = diskStorage();
    const storage: ImageStorage = disk;
    await expect(storage.readHead(badKey, 1)).rejects.toThrow();
    await expect(storage.copy(badKey, finalKey, meta)).rejects.toThrow();
    await expect(storage.copy(key, badKey, meta)).rejects.toThrow();
    await expect(storage.delete(badKey)).rejects.toThrow();
    await expect(storage.signUpload({ key: badKey, ...ticket })).rejects.toThrow();
    await expect(disk.readFinal(badKey)).resolves.toBeNull();
    expect(readdirSync(dir)).toEqual([]);
  });
});
