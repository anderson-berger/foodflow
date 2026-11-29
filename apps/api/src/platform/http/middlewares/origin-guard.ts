// Proteção contra CSRF (spec 000, 7.2).
import { createMiddleware } from 'hono/factory';
import type { AppEnv } from '../context.js';
import { AppError } from '../errors.js';

const GUARDED_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export const originGuard = createMiddleware<AppEnv>(async (c, next) => {
  if (GUARDED_METHODS.has(c.req.method)) {
    const origin = c.req.header('origin');
    const mediaType = c.req.header('content-type')?.split(';')[0]?.trim().toLowerCase();
    if (
      origin === undefined ||
      // hasOwn: um Origin como "constructor" não pode achar nada no protótipo.
      !Object.hasOwn(c.get('config').allowedOrigins, origin) ||
      mediaType !== 'application/json'
    ) {
      throw new AppError('forbidden');
    }
  }
  await next();
});
