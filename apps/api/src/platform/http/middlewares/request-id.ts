import type { Context } from 'hono';
import { createMiddleware } from 'hono/factory';
import { newId } from '../../ids.js';
import type { AppEnv, AuthContext, SessionContext } from '../context.js';

const HEADER = 'x-request-id';
// O valor recebido vai para o log e para a resposta: limita tamanho e caracteres.
const VALID_REQUEST_ID = /^[\w.:-]{1,128}$/;

/** Um segmento depois de /orders/ nunca vai para o log (spec 006, 9.2; decisão 116). */
export const loggedPath = (path: string): string =>
  path.replace(/(\/public\/stores\/by-host\/[^/]+\/orders\/)(?!track$)[^/]+$/, '$1:token');

/**
 * Devolve o id da requisição, criando-o na primeira chamada, e o põe na resposta.
 * Também serve a erros lançados antes do middleware requestId (ex.: originSecret).
 */
export function ensureRequestId(c: Context<AppEnv>): string {
  let requestId = c.get('requestId') as string | undefined;
  if (requestId === undefined) {
    const received = c.req.header(HEADER);
    requestId = received !== undefined && VALID_REQUEST_ID.test(received) ? received : newId();
    c.set('requestId', requestId);
  }
  c.header(HEADER, requestId);
  return requestId;
}

export const requestId = createMiddleware<AppEnv>(async (c, next) => {
  const id = ensureRequestId(c);
  const logger = c.get('logger').child({ requestId: id });
  c.set('logger', logger);
  const startedAt = performance.now();
  await next();
  // Reaplica: um handler que devolve um Response pronto não herda os headers do contexto.
  c.header(HEADER, id);
  // Só existem nos prefixos com sessão (spec 000, 7.5).
  const session = c.get('session') as SessionContext | undefined;
  const auth = c.get('auth') as AuthContext | undefined;
  logger.info(
    {
      ...(session === undefined ? {} : { accountId: session.account.id }),
      ...(auth === undefined ? {} : { tenantId: auth.tenantId }),
      method: c.req.method,
      route: loggedPath(c.req.path),
      status: c.res.status,
      durationMs: Math.round(performance.now() - startedAt),
    },
    'requisição concluída',
  );
});
