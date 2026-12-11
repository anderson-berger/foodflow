import { describe, expect, it } from 'vitest';
import * as core from '../src/index.js';

describe('entrada pública do store-core', () => {
  it('expõe só o que a loja usa', () => {
    expect(Object.keys(core).sort()).toEqual(
      [
        'couponOffer',
        'featuredProducts',
        'groupsOfItem',
        'isDivisible',
        'isMenuProductOrderable',
        'partShares',
        'menuFromPriceCents',
        'productOf',
        'useAddMenuItem',
        'useSizedBuilder',
        'useVariantBuilder',
        'deliverySummary',
        'paymentNames',
        'primaryUnit',
        'statusText',
        'weekRows',
        'featuredItems',
        'formatCents',
        'findPlacedOrder',
        'fromPriceCents',
        'isOrderable',
        'isOrderOpen',
        'paymentLabel',
        'statusLabel',
        'timeline',
        'useOpenOrder',
        'useOrderTracking',
        'productFromPriceCents',
        'maskPhone',
        'maxFlavorsOf',
        'tierBadge',
        'useAddProduct',
        'useAddToCart',
        'useCartQuantity',
        'MAX_ITEM_QUANTITY',
        'useCheckout',
        'useCartStore',
        'usePizzaBuilder',
        'useProductBuilder',
        'useStorefrontStore',
        'deriveTheme',
        'contrastRatio',
        'THEME_SYSTEM_COLORS',
      ].sort(),
    );
  });
});
