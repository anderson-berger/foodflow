// A faixa do cupom divulgado na página da loja (008, loja/faixa-cupom: S1 a S4).
import { DEFAULT_THEME, type PublicStore } from '@foodflow/contracts';
import { useCartStore } from '@foodflow/store-core';
import { DEMO_CATALOG } from '@foodflow/store-core/testing';
import type { App } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import StorePage from '../pages/StorePage.vue';
import { fakeApi, get, json, mountPage, setMobile, settle, text, all } from './helpers';

const unit: PublicStore['units'][number] = {
  id: '01a227dd-5ac1-7f50-8e7d-ff8cacfb1150',
  name: 'Aeroporto',
  phone: '11987654321',
  addressLine: 'Rua A, 1',
  isOpen: true,
  status: { open: true, paused: false, closesAt: '2026-12-03T23:30:00.000Z', opensAt: null },
  week: [],
  delivery: { mode: 'off', feeCents: null, neighborhoods: [], minutes: null },
  pickup: { enabled: false, minutes: null },
  minOrderCents: 0,
  payments: { cash: false, pix: false, credit: false, debit: false, mealVoucher: false },
};

const withCoupon: PublicStore['featuredCoupon'] = {
  code: 'ABC10',
  rule: { kind: 'percent', percent: 10, minOrderCents: 0 },
  firstOrderOnly: false,
  endsOn: null,
};

const storeWith = (featuredCoupon: PublicStore['featuredCoupon']): PublicStore => ({
  storeName: 'Forno Alto',
  appearance: { theme: DEFAULT_THEME, logoUrl: null, coverUrl: null },
  featuredCoupon,
  units: [unit],
});

const BASE = '/by-host/forno-alto.loja.localhost';
const COUPON_STORAGE_KEY = 'ff.coupon.v1';
const BANNER = 'button.coupon-banner';

let app: App | undefined;

async function open(featuredCoupon: PublicStore['featuredCoupon']) {
  fakeApi({
    [BASE]: () => json(storeWith(featuredCoupon)),
    [`${BASE}/pizza/catalog`]: () => json(DEMO_CATALOG),
  });
  app = (await mountPage(StorePage)).app;
}

let warnings: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  localStorage.clear();
  setMobile(true);
  warnings = vi.spyOn(console, 'warn');
});
afterEach(() => {
  app?.unmount();
  document.body.innerHTML = '';
  expect(warnings).not.toHaveBeenCalled();
  localStorage.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('faixa do cupom', () => {
  it('S1: sem cupom divulgado, não há faixa', async () => {
    await open(null);
    expect(all(BANNER)).toHaveLength(0);
  });

  it('S2: mostra o código, a frase e "Toque para usar"', async () => {
    await open(withCoupon);
    const banner = get(BANNER);
    expect(text(banner)).toContain('ABC10');
    expect(text(banner)).toContain('10% em qualquer pedido');
    expect(text(banner)).toContain('Toque para usar');
  });

  it('S3: o toque guarda o código e troca o texto', async () => {
    await open(withCoupon);
    get(BANNER).click();
    await settle();
    expect(useCartStore().couponCode).toBe('ABC10');
    expect(
      (JSON.parse(localStorage.getItem(COUPON_STORAGE_KEY) ?? 'null') as { code: string }).code,
    ).toBe('ABC10');
    expect(text(get(BANNER))).toContain('Guardado para o checkout');
    expect(text(get(BANNER))).not.toContain('Toque para usar');
  });

  it('S4: com o código já guardado, abre como "Guardado para o checkout"', async () => {
    localStorage.setItem(
      COUPON_STORAGE_KEY,
      JSON.stringify({ savedAt: Date.now(), code: 'ABC10' }),
    );
    await open(withCoupon);
    expect(text(get(BANNER))).toContain('Guardado para o checkout');
  });
});
