// API pública do módulo: outros módulos só importam daqui.
export { registerUnitsPublicRoutes } from './units.public.routes.js';
export { registerUnitsRoutes } from './units.routes.js';
export type { UnitStatusChanged } from './units.events.js';
