// API pública do módulo: outros módulos (e o CLI) só importam daqui.
export { registerPlatformAdminRoutes } from './platform-admin.routes.js';
export { createTenant, disableSupportOfAccount } from './platform-admin.service.js';
