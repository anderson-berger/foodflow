// /api/auth/* (spec 000, 7.3).
import {
  InviteInfo,
  LoginResult,
  MeResult,
  type AcceptInviteInput,
  type InviteTokenInput,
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

    checkInvite: (input: InviteTokenInput) =>
      request('/auth/invite/check', InviteInfo, { method: 'POST', body: input }),

    acceptInvite: (input: AcceptInviteInput) =>
      request('/auth/invite/accept', z.void(), { method: 'POST', body: input }),

    logout: () => request('/auth/logout', z.void(), { method: 'POST' }),
  };
}
