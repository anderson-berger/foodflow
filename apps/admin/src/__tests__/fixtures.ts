import { ApiError, type ApiErrorCode } from '@foodflow/api-client';
import { ROLE_PERMISSIONS, type MeResult, type Role, type Unit } from '@foodflow/contracts';

export const COMPANY = { id: 'tenant-1', name: 'Forno Alto', slug: 'forno-alto' };
const membership = (tenantId: string, tenantName: string, role: Role) => ({
  tenantId,
  tenantName,
  role,
});

/** O que o /me devolve para quem tem uma empresa ativa. */
export function meAs(role: Role = 'owner', overrides: Partial<MeResult> = {}): MeResult {
  return {
    account: { id: 'account-1', email: 'dono@forno-alto.test', name: 'Dono' },
    memberships: [membership(COMPANY.id, COMPANY.name, role)],
    activeTenant: COMPANY,
    role,
    permissions: [...ROLE_PERMISSIONS[role]],
    unitScope: 'all',
    ...overrides,
  };
}

export const twoCompanies = [
  membership(COMPANY.id, COMPANY.name, 'owner'),
  membership('tenant-2', 'Nonna Verde', 'manager'),
];

/** Logado, mas ainda sem empresa escolhida. */
export const meWithoutCompany = (memberships = twoCompanies): MeResult =>
  meAs('owner', {
    memberships,
    activeTenant: null,
    role: null,
    permissions: [],
    unitScope: null,
  });

export const apiError = (status: number, code: ApiErrorCode, details?: ApiError['details']) =>
  new ApiError({ status, code, message: `erro ${code}`, details });

export const unit = (overrides: Partial<Unit> = {}): Unit => ({
  id: 'unit-1',
  name: 'Matriz',
  phone: null,
  addressLine: null,
  isOpen: false,
  version: 1,
  createdAt: '2026-01-01T12:00:00.000Z',
  updatedAt: '2026-01-01T12:00:00.000Z',
  ...overrides,
});
