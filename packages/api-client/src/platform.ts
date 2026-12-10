// /api/platform/* (spec 010, seção 7). Só o app da plataforma usa.
import {
  Account,
  CreateTenantResult,
  InviteLink,
  PlatformTenant,
  PlatformTenantDetail,
  SupportState,
  type CreateTenantInput,
  type UpdateTenantInput,
} from '@foodflow/contracts';
import { z } from 'zod';
import type { Request } from './http.js';

const PlatformMe = z.object({ account: Account });
const TenantList = z.array(PlatformTenant);

export function platformApi(request: Request) {
  return {
    platformMe: () => request('/platform/me', PlatformMe),

    listTenants: () => request('/platform/tenants', TenantList),

    createTenant: (input: CreateTenantInput) =>
      request('/platform/tenants', CreateTenantResult, { method: 'POST', body: input }),

    getTenant: (id: string) => request(`/platform/tenants/${id}`, PlatformTenantDetail),

    updateTenant: (id: string, input: UpdateTenantInput) =>
      request(`/platform/tenants/${id}`, PlatformTenant, { method: 'PATCH', body: input }),

    suspendTenant: (id: string) =>
      request(`/platform/tenants/${id}/suspend`, PlatformTenant, { method: 'POST' }),

    reactivateTenant: (id: string) =>
      request(`/platform/tenants/${id}/reactivate`, PlatformTenant, { method: 'POST' }),

    createOwnerInvite: (id: string) =>
      request(`/platform/tenants/${id}/invite`, InviteLink, { method: 'POST' }),

    enterSupport: (id: string) =>
      request(`/platform/tenants/${id}/support`, SupportState, { method: 'POST' }),

    leaveSupport: (id: string) =>
      request(`/platform/tenants/${id}/support`, SupportState, { method: 'DELETE' }),
  };
}
