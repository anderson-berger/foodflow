// Cache-Control das rotas com sessão (spec 000, seção 9). Vale também para as respostas de erro.
import { createMiddleware } from 'hono/factory';
import type { AppEnv } from '../context.js';

export const noStore = createMiddleware<AppEnv>(async (c, next) => {
  c.header('cache-control', 'no-store');
  await next();
});
