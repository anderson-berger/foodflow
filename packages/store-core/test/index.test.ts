import { describe, expect, it } from 'vitest';
import * as core from '../src/index.js';

describe('entrada pública do store-core', () => {
  it('expõe só o que a loja usa', () => {
    expect(Object.keys(core).sort()).toEqual(
      [
        'deliverySummary',
        'paymentNames',
        'primaryUnit',
        'statusText',
        'weekRows',
        'featuredItems',
        'formatCents',
        'fromPriceCents',
        'isOrderable',
        'productFromPriceCents',
        'maxFlavorsOf',
        'tierBadge',
        'useAddProduct',
        'useAddToCart',
        'useCartStore',
        'usePizzaBuilder',
        'useProductBuilder',
        'useStorefrontStore',
      ].sort(),
    );
  });
});
