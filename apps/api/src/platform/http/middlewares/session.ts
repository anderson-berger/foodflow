// Cookie → sessão válida → conta; senão 401 (spec 000, 7.5).
import { createMiddleware } from 'hono/factory';
import { authenticate } from '../../auth/auth.service.js';
import { sessionCookie } from '../../auth/cookie.js';
import type { AppEnv } from '../context.js';
import { AppError } from '../errors.js';

export const session = createMiddleware<AppEnv>(async (c, next) => {
  const found = await authenticate(sessionCookie.read(c), c.get('clock'));
  if (!found) throw new AppError('unauthenticated');
  c.set('session', found);
  await next();
});
