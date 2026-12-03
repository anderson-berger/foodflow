// API pública do módulo: outros módulos só importam daqui.
export { registerProductCatalogPublicRoutes } from './product-catalog.public.routes.js';
export { registerProductCatalogRoutes } from './product-catalog.routes.js';
export {
  DEMO_PRODUCT_SEED,
  seedProductCatalog,
  type ProductCatalogSeed,
} from './product-catalog.seed.js';
export {
  setProductOptionItemSoldOut,
  setProductSoldOut,
  setVariantSoldOut,
} from './product-catalog.repository.js';
export { loadPublicProductCatalog } from './product-catalog.service.js';
