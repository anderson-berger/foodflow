// Exige operador ativo da plataforma; roda depois do session (spec 010, A3).
import { createMiddleware } from 'hono/factory';
import { operatorsRepo } from '../../auth/operators.repo.js';
import type { AppEnv } from '../context.js';
import { AppError } from '../errors.js';

export const platformContext = createMiddleware<AppEnv>(async (c, next) => {
  const session = c.get('session');
  if (session.app !== 'platform') throw new AppError('unauthenticated');
  if (!(await operatorsRepo.isActive(session.account.id))) throw new AppError('unauthenticated');
  c.set('operator', { accountId: session.account.id });
  await next();
});
