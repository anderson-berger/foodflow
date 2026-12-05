// Rotas que só existem em dev, teste e e2e: fazem o papel do S3 e do CloudFront (ADR-003).
import type { Hono } from 'hono';
import type { AppEnv } from '../http/context.js';
import { AppError } from '../http/errors.js';
import { route } from '../http/route.js';
import { IMAGE_CACHE_CONTROL } from './confirm-upload.js';
import type { DiskImageStorage } from './disk-storage.js';

const IMG_PREFIX = '/api/dev/img/';

export function registerDevImageRoutes(app: Hono<AppEnv>, storage: DiskImageStorage): void {
  route(app, { method: 'post', path: '/dev/uploads', public: true }, {}, async (c) => {
    const form = await c.req.parseBody().catch(() => {
      throw new AppError('validation_failed', [{ path: '', issue: 'invalid_multipart' }]);
    });
    const fields: Record<string, string | undefined> = {};
    for (const [name, value] of Object.entries(form)) {
      if (typeof value === 'string') fields[name] = value;
    }
    const file = form['file'];
    if (!(file instanceof File)) {
      throw new AppError('validation_failed', [{ path: 'file', issue: 'required' }]);
    }
    await storage.acceptUpload(fields, file);
    return c.body(null, 204);
  });

  route(app, { method: 'get', path: '/dev/img/*', public: true }, {}, async (c) => {
    let key: string;
    try {
      key = decodeURIComponent(c.req.path.slice(IMG_PREFIX.length));
    } catch {
      throw new AppError('not_found');
    }
    const image = await storage.readFinal(key);
    if (image === null) throw new AppError('not_found');
    return c.body(image.bytes as Uint8Array<ArrayBuffer>, 200, {
      'Content-Type': image.contentType,
      'Cache-Control': IMAGE_CACHE_CONTROL,
    });
  });
}
