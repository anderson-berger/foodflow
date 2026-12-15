// O comportamento da loja, sem visual (spec 003, seção 4; decisão 76). Um front da loja
// importa daqui e só daqui; nenhum .vue e nenhum CSS entram neste pacote.
export { useCartStore, type CartItem } from './cart/cart.js';
export {
  MAX_ITEM_QUANTITY,
  useCartQuantity,
  type QuantityOutcome,
} from './cart/useCartQuantity.js';
export { couponOffer } from './checkout/coupon.js';
export { formatCents } from './format.js';
// Cardápio novo (spec 013). Os nomes que a loja de hoje já usa ganham o prefixo "menu".
export {
  featuredProducts,
  fromPriceCents as menuFromPriceCents,
  groupsOfItem,
  isDivisible,
  isOrderable as isMenuProductOrderable,
  productOf,
  type MenuCategory,
  type MenuGroup,
  type MenuProduct,
  type ProductRef,
} from './menu-builder/menu.js';
// A fração de cada produto no item com partes ("1/2 Calabresa"): a mesma conta do servidor.
export { partShares, type PartShare } from '@foodflow/menu-pricing';
export {
  useAddMenuItem,
  type AddMenuItem,
  type AddOutcome,
  type MenuItemBuilder,
} from './menu-builder/useAddMenuItem.js';
export {
  useSizedBuilder,
  type SizedBreakdown,
  type SizedBuilder,
  type SizedGroupCost,
} from './menu-builder/useSizedBuilder.js';
export { useVariantBuilder, type VariantBuilder } from './menu-builder/useVariantBuilder.js';
export { deliverySummary, paymentNames, weekRows, type WeekRow } from './operation/conditions.js';
export { primaryUnit, statusText } from './operation/status-text.js';
export { useStorefrontStore, type StorefrontStatus } from './storefront/storefront.js';
export { maskPhone, maskPostalCode } from './checkout/form.js';
export { findOrder as findPlacedOrder } from './checkout/orders-storage.js';
export { useCheckout, type Checkout } from './checkout/useCheckout.js';
export {
  isOpen as isOrderOpen,
  paymentLabel,
  statusLabel,
  timeline,
  type TimelineStep,
} from './order/order-status.js';
export { useOpenOrder } from './order/useOpenOrder.js';
export { useOrderTracking } from './order/useOrderTracking.js';
export { useVisibleInterval } from './polling/useVisibleInterval.js';
export { contrastRatio } from './theme/color.js';
export { deriveTheme, THEME_SYSTEM_COLORS } from './theme/deriveTheme.js';
