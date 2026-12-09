// Monta o AuthContext da empresa ativa; roda depois do session (spec 000, 7.5).
import { createMiddleware } from 'hono/factory';
import { resolveTenantAccess } from '../../auth/auth.service.js';
import type { AppEnv } from '../context.js';
import { AppError } from '../errors.js';

export const tenantContext = createMiddleware<AppEnv>(async (c, next) => {
  const session = c.get('session');
  // A4: a sessão platform não tem empresa; nem consulta o tenant.
  if (session.app === 'platform') throw new AppError('unauthenticated');
  const access = await resolveTenantAccess(session);
  if (!access) throw new AppError('tenant_not_selected');
  c.set('auth', access.auth);
  await next();
});
