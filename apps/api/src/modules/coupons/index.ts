// API pública do módulo: outros módulos só importam daqui.
export { registerCouponsRoutes } from './coupons.routes.js';
export { registerCouponsPublicRoutes } from './coupons.public.routes.js';
export { applyCoupon, findFeaturedCoupon } from './coupons.public.service.js';
