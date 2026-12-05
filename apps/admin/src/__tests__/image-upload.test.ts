// Envio direto da imagem (spec 007, seção 6.1).
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { uploadImage, UPLOAD_ERROR_MESSAGE } from '../images/upload';
import { api } from './api-mock';

vi.mock('../boot/api', () => import('./api-mock'));

const ticket = {
  key: 'tmp/abc.webp',
  url: 'https://bucket.test/up',
  fields: { policy: 'p', 'x-amz-signature': 's', key: 'tmp/abc.webp' },
};
const blob = new Blob(['x'], { type: 'image/webp' });

beforeEach(() => {
  vi.resetAllMocks();
  api.requestImageUpload.mockResolvedValue(ticket);
});

describe('uploadImage', () => {
  it('A3: ticket, POST com os campos na ordem e o file por último', async () => {
    const send = vi.fn<typeof fetch>().mockResolvedValue({ ok: true } as Response);

    await expect(uploadImage(blob, { fetch: send })).resolves.toBe('tmp/abc.webp');

    expect(api.requestImageUpload).toHaveBeenCalledWith({ contentType: 'image/webp' });
    const [url, init] = send.mock.calls[0]! as [string, RequestInit];
    expect(url).toBe(ticket.url);
    expect(init.method).toBe('POST');
    expect(init.headers).toBeUndefined();
    expect([...(init.body as FormData).keys()]).toEqual([
      'policy',
      'x-amz-signature',
      'key',
      'file',
    ]);
  });

  it('A4: resposta 403 ou rede caída dão a mensagem do envio e não confirmam', async () => {
    await expect(
      uploadImage(blob, { fetch: vi.fn().mockResolvedValue({ ok: false, status: 403 }) }),
    ).rejects.toThrow(UPLOAD_ERROR_MESSAGE);
    await expect(
      uploadImage(blob, { fetch: vi.fn().mockRejectedValue(new TypeError('rede')) }),
    ).rejects.toThrow(UPLOAD_ERROR_MESSAGE);
    expect(api.putAppearanceImage).not.toHaveBeenCalled();
  });
});
