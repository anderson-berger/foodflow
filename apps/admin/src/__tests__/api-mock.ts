// Substitui o api-client do boot. Uso: vi.mock('../boot/api', () => import('./api-mock'));
import type { ApiClient } from '@foodflow/api-client';
import { vi, type Mock } from 'vitest';

const names = [
  'login',
  'selectTenant',
  'me',
  'logout',
  'staffLeaveSupport',
  'checkInvite',
  'acceptInvite',
  'listUnits',
  'createUnit',
  'getUnit',
  'updateUnit',
  'openUnit',
  'closeUnit',
  'getUnitOperation',
  'putUnitShifts',
  'putUnitSettings',
  'createNeighborhood',
  'updateNeighborhood',
  'reorderNeighborhoods',
  'pixPreview',
  'getStoreByHost',
  'getStaffMenu',
  'setAvailability',
  'getCatalogSettings',
  'putCatalogSettings',
  'getAppearance',
  'putAppearanceTheme',
  'putAppearanceImage',
  'deleteAppearanceImage',
  'requestImageUpload',
  'listStaffOrders',
  'getStaffOrder',
  'setOrderStatus',
  'setOrderPayment',
  'listCoupons',
  'createCoupon',
  'updateCoupon',
  'archiveCoupon',
] as const satisfies readonly (keyof ApiClient)[];

export const api = Object.fromEntries(names.map((name) => [name, vi.fn()])) as Record<
  (typeof names)[number],
  Mock
>;
