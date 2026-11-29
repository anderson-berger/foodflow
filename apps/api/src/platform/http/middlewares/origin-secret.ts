// Garante que a requisição passou pelo CloudFront (spec 000, 7.5).
import { createHash, timingSafeEqual } from 'node:crypto';
import { createMiddleware } from 'hono/factory';
import type { AppEnv } from '../context.js';
import { AppError } from '../errors.js';

// Compara os hashes porque o timingSafeEqual exige o mesmo tamanho.
const digest = (value: string) => createHash('sha256').update(value).digest();

export const originSecret = createMiddleware<AppEnv>(async (c, next) => {
  const expected = c.get('config').originSecret;
  if (expected !== undefined) {
    const received = c.req.header('x-origin-secret');
    if (received === undefined || !timingSafeEqual(digest(received), digest(expected))) {
      throw new AppError('forbidden');
    }
  }
  await next();
});
