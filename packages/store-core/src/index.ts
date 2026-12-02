// O comportamento da loja, sem visual (spec 003, seção 4; decisão 76). Um front da loja
// importa daqui e só daqui; nenhum .vue e nenhum CSS entram neste pacote.
export { useCartStore, type CartItem } from './cart/cart.js';
export { formatCents } from './format.js';
export { fromPriceCents, maxFlavorsOf, tierBadge } from './pizza-builder/menu.js';
export { useAddToCart, type AddOutcome, type AddToCart } from './pizza-builder/useAddToCart.js';
export {
  usePizzaBuilder,
  type Breakdown,
  type GroupCost,
  type PizzaBuilder,
} from './pizza-builder/usePizzaBuilder.js';
export { useStorefrontStore, type StorefrontStatus } from './storefront/storefront.js';
