import { ApiError, type ApiErrorCode } from '@foodflow/api-client';
import type { InviteLink, PlatformTenant, PlatformTenantDetail } from '@foodflow/contracts';

export const OPERATOR = {
  id: '0198a227-dd5a-7f50-8e7d-ff8cacfb1150',
  email: 'op@foodflow.test',
  name: 'Ana Operadora',
};

export const apiError = (
  status: number,
  code: ApiErrorCode,
  details?: { path: string; issue: string }[],
) => new ApiError({ status, code, message: `mensagem de ${code}`, details });

export const tenant = (overrides: Partial<PlatformTenant> = {}): PlatformTenant => ({
  id: '0198a227-dd5a-7f50-8e7d-ff8cacfb1151',
  slug: 'cap-forno-alto',
  name: 'Forno Alto',
  status: 'active',
  plan: 'Básico',
  storeModel: 'standard',
  storeUrl: 'http://cap-forno-alto.loja.localhost:9002',
  createdAt: '2026-12-09T12:00:00.000Z',
  situation: {
    lastOrderAt: null,
    ordersThisMonth: 0,
    autoCancelledThisMonth: 0,
    failures7d: 0,
    ownerAccess: 'active',
    activeSupport: [],
  },
  ...overrides,
});

const ADMIN_URL = 'http://localhost:9000';

export const detail = (overrides: Partial<PlatformTenantDetail> = {}): PlatformTenantDetail => ({
  ...tenant(),
  notes: null,
  owner: { name: 'Maria', email: 'maria@forno.test' },
  audit: [],
  support: { active: false, adminUrl: ADMIN_URL },
  ...overrides,
});

export const INVITE_URL = `http://localhost:9000/definir-senha?token=${'a'.repeat(43)}`;

export const invite = (overrides: Partial<InviteLink> = {}): InviteLink => ({
  url: INVITE_URL,
  purpose: 'first_access',
  expiresAt: '2026-12-12T12:00:00.000Z',
  ...overrides,
});
