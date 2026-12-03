// API pública do módulo: outros módulos só importam daqui.
export { registerPizzaCatalogPublicRoutes } from './pizza-catalog.public.routes.js';
export { registerPizzaCatalogRoutes } from './pizza-catalog.routes.js';
export { DEMO_PIZZA_SEED, seedPizzaCatalog, type PizzaCatalogSeed } from './pizza-catalog.seed.js';
export { setFlavorSoldOut, setOptionItemSoldOut } from './pizza-catalog.repository.js';
export { loadPublicPizzaCatalog } from './pizza-catalog.service.js';
