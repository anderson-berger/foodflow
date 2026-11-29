import { ERRORS, type ErrorBody, type ErrorCode, type ErrorDetail } from '@foodflow/contracts';
import type { Context, ErrorHandler, NotFoundHandler } from 'hono';
import type { AppEnv } from './context.js';
import { ensureRequestId } from './middlewares/request-id.js';

export class AppError extends Error {
  constructor(
    readonly code: ErrorCode,
    readonly details?: readonly ErrorDetail[],
  ) {
    super(code);
    this.name = 'AppError';
  }
}

/** Único lugar que monta a resposta de erro. */
function errorResponse(
  c: Context<AppEnv>,
  code: ErrorCode,
  details?: readonly ErrorDetail[],
): Response {
  const { status, message } = ERRORS[code];
  const body: ErrorBody = {
    error: { code, message, ...(details === undefined ? {} : { details }) },
    requestId: ensureRequestId(c),
  };
  return c.json(body, status);
}

export const onError: ErrorHandler<AppEnv> = (err, c) => {
  if (err instanceof AppError && err.code !== 'internal_error') {
    return errorResponse(c, err.code, err.details);
  }
  // O detalhe e o stack ficam só no log.
  c.get('logger').error({ err, requestId: ensureRequestId(c) }, 'erro não tratado');
  return errorResponse(c, 'internal_error');
};

export const notFound: NotFoundHandler<AppEnv> = (c) => errorResponse(c, 'not_found');
