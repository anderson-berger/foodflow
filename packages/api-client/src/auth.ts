// /api/auth/* (spec 000, 7.3).
import {
  LoginResult,
  MeResult,
  type LoginInput,
  type SelectTenantInput,
} from '@foodflow/contracts';
import { z } from 'zod';
import type { Request } from './http.js';

export function authApi(request: Request) {
  return {
    login: (input: LoginInput) =>
      request('/auth/login', LoginResult, { method: 'POST', body: input }),

    selectTenant: (input: SelectTenantInput) =>
      request('/auth/tenant', z.void(), { method: 'POST', body: input }),

    me: () => request('/auth/me', MeResult),

    logout: () => request('/auth/logout', z.void(), { method: 'POST' }),
  };
}
