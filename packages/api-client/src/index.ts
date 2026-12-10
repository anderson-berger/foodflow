// Cliente HTTP tipado dos fronts: uma função por endpoint, sempre na mesma origem, em /api.
import { appearanceStaffApi } from './appearance-staff.js';
import { couponsStaffApi } from './coupons-staff.js';
import { authApi } from './auth.js';
import { catalogStaffApi } from './catalog-staff.js';
import { createRequest, type Fetch } from './http.js';
import { menuStaffApi } from './menu-staff.js';
import { ordersStaffApi } from './orders-staff.js';
import { pizzaStaffApi } from './pizza-staff.js';
import { platformApi } from './platform.js';
import { productsStaffApi } from './products-staff.js';
import { supportStaffApi } from './support-staff.js';
import { publicApi } from './public.js';
import { unitsApi } from './units.js';
import { unitsOperationApi } from './units-operation.js';

export { ApiError, toApiError, type ApiErrorCode } from './errors.js';
export type { Fetch } from './http.js';
export type { CouponChanges, NewCoupon } from './coupons-staff.js';
export type { NewUnit } from './units.js';
export type {
  NewMenuCategory,
  NewMenuGrid,
  NewMenuIngredient,
  NewMenuSize,
  NewMenuTier,
} from './menu-staff.js';
export type {
  NewOptionGroup,
  NewOptionItem,
  NewPizzaFlavor,
  NewPizzaSize,
  NewPriceTier,
} from './pizza-staff.js';
export type {
  NewProduct,
  NewProductCategory,
  NewProductOptionGroup,
  NewProductOptionItem,
  NewProductVariant,
} from './products-staff.js';

export interface ApiClientOptions {
  /** Só para testes. */
  fetch?: Fetch;
}

export function createApiClient(options: ApiClientOptions = {}) {
  // O fetch do navegador falha se for chamado fora do window: por isso a função em volta.
  const request = createRequest(options.fetch ?? ((input, init) => globalThis.fetch(input, init)));
  return {
    ...authApi(request),
    ...unitsApi(request),
    ...unitsOperationApi(request),
    ...publicApi(request),
    ...pizzaStaffApi(request),
    ...productsStaffApi(request),
    ...menuStaffApi(request),
    ...catalogStaffApi(request),
    ...appearanceStaffApi(request),
    ...couponsStaffApi(request),
    ...ordersStaffApi(request),
    ...supportStaffApi(request),
    ...platformApi(request),
  };
}

export type ApiClient = ReturnType<typeof createApiClient>;
