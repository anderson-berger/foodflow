// Substitui o api-client do boot. Uso: vi.mock('../boot/api', () => import('./api-mock'));
import type { ApiClient } from '@foodflow/api-client';
import { vi, type Mock } from 'vitest';

const names = [
  'login',
  'selectTenant',
  'me',
  'logout',
  'listUnits',
  'createUnit',
  'getUnit',
  'updateUnit',
  'openUnit',
  'closeUnit',
  'getStoreByHost',
  'getStaffPizzaCatalog',
  'createPizzaSize',
  'updatePizzaSize',
  'createPriceTier',
  'updatePriceTier',
  'createPizzaFlavor',
  'updatePizzaFlavor',
  'createOptionGroup',
  'updateOptionGroup',
  'createOptionItem',
  'updateOptionItem',
  'getPizzaSettings',
  'putPizzaSettings',
  'getStaffProductCatalog',
  'createProductCategory',
  'updateProductCategory',
  'reorderProductCategories',
  'createProduct',
  'updateProduct',
  'reorderProducts',
  'createProductVariant',
  'updateProductVariant',
  'reorderProductVariants',
  'setProductOptionGroups',
  'createProductOptionGroup',
  'updateProductOptionGroup',
  'reorderProductOptionGroups',
  'createProductOptionItem',
  'updateProductOptionItem',
  'reorderProductOptionItems',
] as const satisfies readonly (keyof ApiClient)[];

export const api = Object.fromEntries(names.map((name) => [name, vi.fn()])) as Record<
  (typeof names)[number],
  Mock
>;
