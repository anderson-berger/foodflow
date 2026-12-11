// API pública do módulo: outros módulos só importam daqui.
export { registerMenuPublicRoutes } from './menu.public.routes.js';
export { registerMenuRoutes } from './menu.routes.js';
export { DEMO_MENU_SEED, seedMenu, type MenuSeed } from './menu.seed.js';
export { loadPublicMenu } from './menu.public.service.js';
export {
  setMenuOptionItemSoldOut,
  setMenuProductSoldOut,
  setMenuVariantSoldOut,
} from './menu.repository.js';
