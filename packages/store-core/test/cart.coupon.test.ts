// O código do cupom no aparelho (008, loja/cupom-checkout: K4 a K6).
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadCoupon } from '../src/cart/coupon-storage.js';
import { useCartStore } from '../src/index.js';

const KEY = 'ff.coupon.v1';
const HOUR = 60 * 60 * 1000;

/** "Recarregar a página": um Pinia novo lê de novo o que está salvo. */
function reload() {
  setActivePinia(createPinia());
  return useCartStore();
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-02T12:00:00Z'));
  setActivePinia(createPinia());
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('cupom salvo no aparelho', () => {
  it('K4: setCoupon e recarregar', () => {
    useCartStore().setCoupon('ABC10');
    expect(reload().couponCode).toBe('ABC10');
  });

  it('K5: vencido, JSON quebrado e sem localStorage dão null, sem lançar', () => {
    useCartStore().setCoupon('ABC10');
    vi.setSystemTime(Date.now() + 25 * HOUR);
    expect(loadCoupon()).toBeNull();
    expect(localStorage.getItem(KEY)).toBeNull();

    localStorage.setItem(KEY, '{quebrado');
    expect(loadCoupon()).toBeNull();
    expect(localStorage.getItem(KEY)).toBeNull();

    vi.stubGlobal('localStorage', undefined);
    expect(loadCoupon()).toBeNull();
    expect(() => useCartStore().setCoupon('XYZ')).not.toThrow();
  });

  it('K6: cart.clear() não mexe no cupom', () => {
    const cart = useCartStore();
    cart.setCoupon('ABC10');
    cart.clear();
    expect(cart.couponCode).toBe('ABC10');
    expect(reload().couponCode).toBe('ABC10');
  });
});
