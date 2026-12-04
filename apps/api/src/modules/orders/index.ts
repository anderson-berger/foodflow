// API pública do módulo: outros módulos só importam daqui.
export { registerOrdersPublicRoutes } from './orders.public.routes.js';
export type { OrderAutoCancelDue, OrderCreated } from './orders.events.js';
