// Checagem declarativa de permissão, aplicada pelo route() (spec 000, seção 8).
import { ROLE_PERMISSIONS, type Permission } from '@foodflow/contracts';
import type { Context } from 'hono';
import type { AppEnv, AuthContext } from '../http/context.js';
import { AppError } from '../http/errors.js';

export function requirePermission(c: Context<AppEnv>, permission: Permission): void {
  const auth = c.get('auth') as AuthContext | undefined;
  // Sem AuthContext a rota foi montada sem o tenantContext: erro de programação, e nada passa.
  if (!auth) throw new Error('rota com permissão sem AuthContext');
  if (!ROLE_PERMISSIONS[auth.role].includes(permission)) throw new AppError('forbidden');
}
