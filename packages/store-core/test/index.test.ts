import { describe, expect, it } from 'vitest';
import * as core from '../src/index.js';

describe('entrada pública do store-core', () => {
  it('expõe só o que a loja usa', () => {
    expect(Object.keys(core).sort()).toEqual(
      [
        'formatCents',
        'fromPriceCents',
        'maxFlavorsOf',
        'tierBadge',
        'useAddToCart',
        'useCartStore',
        'usePizzaBuilder',
        'useStorefrontStore',
      ].sort(),
    );
  });
});
