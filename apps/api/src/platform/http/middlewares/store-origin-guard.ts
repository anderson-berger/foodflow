// Origem do POST público que grava (decisão 104, ADR-002).
import { createMiddleware } from 'hono/factory';
import type { AppEnv } from '../context.js';
import { AppError } from '../errors.js';

const GUARDED_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/** O hostname do Origin, ou null se faltar ou não for uma URL. Porta e esquema não importam. */
function originHostname(origin: string | undefined): string | null {
  if (origin === undefined) return null;
  try {
    return new URL(origin).hostname.toLowerCase();
  } catch {
    return null;
  }
}

/** Não consulta o banco: um host inexistente vira 404 no service (resolvePublicTenant). */
export const storeOriginGuard = createMiddleware<AppEnv>(async (c, next) => {
  if (GUARDED_METHODS.has(c.req.method)) {
    const mediaType = c.req.header('content-type')?.split(';')[0]?.trim().toLowerCase();
    const hostname = originHostname(c.req.header('origin'));
    if (
      mediaType !== 'application/json' ||
      hostname === null ||
      hostname !== c.req.param('host')?.toLowerCase()
    ) {
      throw new AppError('forbidden');
    }
  }
  await next();
});
