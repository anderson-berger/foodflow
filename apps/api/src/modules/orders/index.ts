// API pública do módulo: outros módulos só importam daqui.
export { autoCancelDue } from './orders.auto-cancel.js';
export { ordersSituation, type OrdersSituation } from './orders.situation.js';
export { registerOrdersPublicRoutes } from './orders.public.routes.js';
export { registerOrdersStaffRoutes } from './orders.staff.routes.js';
export type {
  OrderAutoCancelDue,
  OrderCreated,
  OrderPaymentChanged,
  OrderStatusChanged,
} from './orders.events.js';
