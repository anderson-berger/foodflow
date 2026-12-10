// Texto de um erro para a tela.
import { ApiError } from '@foodflow/api-client';
import { ERRORS } from '@foodflow/contracts';

export const errorMessage = (error: unknown): string =>
  error instanceof ApiError
    ? `${error.message}.`
    : // Falha de rede chega como o erro do próprio fetch.
      'Não foi possível falar com o servidor. Tente de novo.';

const LOGIN_MESSAGES: Partial<Record<ApiError['code'], string>> = {
  invalid_credentials: 'E-mail ou senha incorretos.',
  too_many_attempts: 'Muitas tentativas. Tente de novo em alguns minutos.',
  // A mensagem do contrato já termina em ponto.
  tenant_suspended: ERRORS.tenant_suspended.message,
};

export const loginErrorMessage = (error: unknown): string =>
  (error instanceof ApiError ? LOGIN_MESSAGES[error.code] : undefined) ?? errorMessage(error);

export const NO_COMPANY_MESSAGE = 'Sua conta não tem acesso a nenhuma empresa.';
export const PASSWORD_SET_MESSAGE = 'Senha definida. Entre com o seu e-mail e a senha nova.';
export const INVITE_INVALID_MESSAGE = 'Este link não vale mais. Peça um novo ao suporte.';
export const SESSION_EXPIRED_MESSAGE = 'Sessão expirada. Entre de novo.';
export const SUPPORT_LEFT_MESSAGE = 'Você saiu do modo suporte.';
