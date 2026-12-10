// Substitui o api-client do boot. Uso: vi.mock('../boot/api', () => import('./api-mock'));
import type { ApiClient } from '@foodflow/api-client';
import { vi, type Mock } from 'vitest';

const names = [
  'login',
  'logout',
  'platformMe',
  'listTenants',
  'createTenant',
  'getTenant',
  'updateTenant',
  'suspendTenant',
  'reactivateTenant',
  'createOwnerInvite',
  'enterSupport',
  'leaveSupport',
] as const satisfies readonly (keyof ApiClient)[];

export const api = Object.fromEntries(names.map((name) => [name, vi.fn()])) as Record<
  (typeof names)[number],
  Mock
>;
