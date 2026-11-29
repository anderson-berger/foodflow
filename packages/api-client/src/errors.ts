// Erros do cliente, no formato da seção 9 da spec 000.
import { ERRORS, type ErrorCode, type ErrorDetail } from '@foodflow/contracts';
import { z } from 'zod';

/** invalid_response só existe no cliente: a API respondeu algo fora do contrato. */
export type ApiErrorCode = ErrorCode | 'invalid_response';

export class ApiError extends Error {
  readonly status: number;
  readonly code: ApiErrorCode;
  readonly details: readonly ErrorDetail[] | undefined;
  /** Ausente quando a resposta não veio da API (ex.: um 502 do CloudFront). */
  readonly requestId: string | undefined;

  constructor(error: {
    status: number;
    code: ApiErrorCode;
    message: string;
    details?: readonly ErrorDetail[] | undefined;
    requestId?: string | undefined;
  }) {
    super(error.message);
    this.name = 'ApiError';
    this.status = error.status;
    this.code = error.code;
    this.details = error.details;
    this.requestId = error.requestId;
  }
}

const ErrorResponse = z.object({
  error: z.object({
    code: z.enum(Object.keys(ERRORS) as [ErrorCode, ...ErrorCode[]]),
    message: z.string(),
    details: z.array(z.object({ path: z.string(), issue: z.string() })).optional(),
  }),
  requestId: z.string(),
});

/** `body` é o JSON da resposta de erro, ou undefined se ela não era JSON. */
export function toApiError(status: number, body: unknown): ApiError {
  const parsed = ErrorResponse.safeParse(body);
  if (!parsed.success) {
    return new ApiError({ status, code: 'internal_error', message: ERRORS.internal_error.message });
  }
  const { error, requestId } = parsed.data;
  return new ApiError({ status, ...error, requestId });
}
