// Códigos de erro da API (spec 000, seção 9). A mensagem é o texto exibido ao usuário.
export const ERRORS = {
  validation_failed: { status: 400, message: 'Dados inválidos' },
  unauthenticated: { status: 401, message: 'Faça login para continuar' },
  invalid_credentials: { status: 401, message: 'E-mail ou senha incorretos' },
  forbidden: { status: 403, message: 'Acesso negado' },
  tenant_not_selected: { status: 403, message: 'Selecione uma empresa' },
  not_found: { status: 404, message: 'Não encontrado' },
  version_conflict: { status: 409, message: 'O registro foi alterado. Recarregue e tente de novo' },
  too_many_attempts: { status: 429, message: 'Muitas tentativas. Tente mais tarde' },
  internal_error: { status: 500, message: 'Erro interno' },
} as const;

export type ErrorCode = keyof typeof ERRORS;
export type ErrorStatus = (typeof ERRORS)[ErrorCode]['status'];

export interface ErrorDetail {
  path: string;
  issue: string;
}

/** Corpo de toda resposta de erro. */
export interface ErrorBody {
  error: { code: ErrorCode; message: string; details?: readonly ErrorDetail[] };
  requestId: string;
}
