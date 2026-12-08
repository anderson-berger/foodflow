// O cupom no useCheckout (008, loja/cupom-checkout: K7 a K16). Só o fetch é falso.
import type { PublicCoupon, PublicStore } from '@foodflow/contracts';
import { quotePizza } from '@foodflow/pizza-pricing';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';
import { useCartStore, useCheckout, useStorefrontStore } from '../src/index.js';
import { newTrackingToken } from '../src/checkout/attempt.js';
import { loadCoupon } from '../src/cart/coupon-storage.js';
import { formatCents } from '../src/format.js';
import {
  DEMO_CATALOG,
  FLAVOR,
  FORNO_ALTO_STORE,
  ITEM,
  SIZE,
  apiError,
  fakeApi,
  json,
} from '../testing/index.js';

const store: PublicStore = structuredClone(FORNO_ALTO_STORE);
store.units[0]!.pickup = { enabled: true, minutes: { min: 20, max: 30 } };
store.units[0]!.payments = { ...store.units[0]!.payments, pix: true };

const TOKEN = newTrackingToken();

const percent = (code = 'ABC10', percentValue = 10, minOrderCents = 0): PublicCoupon => ({
  code,
  rule: { kind: 'percent', percent: percentValue, minOrderCents },
  firstOrderOnly: false,
  endsOn: null,
});

beforeEach(() => setActivePinia(createPinia()));
afterEach(() => vi.unstubAllGlobals());

function addPizza() {
  const input = {
    sizeId: SIZE.media,
    fractions: [{ position: 0, flavorId: FLAVOR.calabresa }],
    options: [{ itemId: ITEM.semBorda }],
    quantity: 1,
  };
  const result = quotePizza(DEMO_CATALOG, input);
  if (!result.ok) throw new Error(result.error);
  useCartStore().add('Média', input, result.quote);
  return result.quote.totalCents;
}

interface Routes {
  check?: () => Response | Promise<Response>;
  orders?: () => Response | Promise<Response>;
  phone?: string;
  saved?: string;
}

async function setup({ check = () => json(percent()), orders, phone, saved }: Routes = {}) {
  const fetch = fakeApi({
    '/by-host/forno-alto.loja.localhost': () => json(store),
    '/pizza/catalog': () => json(DEMO_CATALOG),
    '/coupons/check': check,
    '/orders': orders ?? (() => json({ number: 7, trackingToken: TOKEN }, 201)),
  });
  const subtotal = addPizza();
  if (saved) useCartStore().setCoupon(saved);
  await useStorefrontStore().load();
  const checkout = useCheckout();
  Object.assign(checkout.form, { name: 'Maria Souza', phone: phone ?? '(11) 98765-4321' });
  await nextTick();
  fetch.mockClear();
  const calls = (end: string) =>
    fetch.mock.calls
      .filter(([url]) => url.endsWith(end))
      .map(([, init]) => JSON.parse(init?.body as string) as Record<string, unknown>);
  return {
    fetch,
    checkout,
    subtotal,
    checks: () => calls('/coupons/check'),
    bodies: () => calls('/orders'),
  };
}

describe('applyCoupon', () => {
  it('K7: com telefone completo leva code e phone; pela metade, só code; guarda no aparelho', async () => {
    const full = await setup();
    full.checkout.couponInput.value = 'abc10';
    await full.checkout.applyCoupon();
    expect(full.checks()).toEqual([{ code: 'ABC10', phone: '11987654321' }]);
    expect(full.checkout.coupon.value?.code).toBe('ABC10');
    expect(loadCoupon()).toBe('ABC10');
    expect(full.checkout.couponInput.value).toBe('');
    expect(full.checkout.couponError.value).toBeNull();

    setActivePinia(createPinia());
    localStorage.clear();
    const half = await setup({ phone: '(11) 9876' });
    await half.checkout.applyCoupon('ABC10');
    expect(half.checks()).toEqual([{ code: 'ABC10' }]);
    expect(half.checkout.coupon.value).not.toBeNull();
    expect(loadCoupon()).toBe('ABC10');
  });

  it('K8: código fora do formato não chama a API', async () => {
    const { checkout, checks } = await setup();
    await checkout.applyCoupon('a');
    expect(checks()).toHaveLength(0);
    expect(checkout.couponError.value).toBe('Cupom inválido');
  });

  it('K9: 422 coupon_expired tira o cupom e não guarda nada', async () => {
    const { checkout } = await setup({ check: () => apiError(422, 'coupon_expired') });
    await checkout.applyCoupon('ABC10');
    expect(checkout.coupon.value).toBeNull();
    expect(loadCoupon()).toBeNull();
    expect(checkout.couponError.value).toBe('Este cupom expirou');
  });

  it('429 e rede mantêm o cupom que já havia', async () => {
    let answer: () => Response | Promise<Response> = () => json(percent());
    const { checkout } = await setup({ check: () => answer() });
    await checkout.applyCoupon('ABC10');
    answer = () => apiError(429, 'rate_limited');
    await checkout.applyCoupon('OUTRO');
    expect(checkout.coupon.value?.code).toBe('ABC10');
    expect(checkout.couponError.value).toBe('Muitas tentativas. Tente em alguns minutos.');
    answer = () => Promise.reject(new TypeError('Failed to fetch'));
    await checkout.applyCoupon('OUTRO');
    expect(checkout.coupon.value?.code).toBe('ABC10');
    expect(checkout.couponError.value).toBe('Não foi possível enviar. Tente de novo.');
  });
});

describe('a conta do desconto', () => {
  it('K10: 10% sobre o subtotal; o total desconta', async () => {
    const { checkout, subtotal } = await setup();
    await checkout.applyCoupon('ABC10');
    expect(checkout.discountCents.value).toBe(Math.floor(subtotal / 10));
    expect(checkout.totalCents.value).toBe(subtotal - Math.floor(subtotal / 10));
  });

  it('K11: abaixo do mínimo o desconto é 0, a mensagem aparece e o envio vai sem cupom', async () => {
    const { checkout, subtotal, bodies } = await setup({
      check: () =>
        json({
          code: 'FIXO15',
          rule: { kind: 'fixed', amountCents: 1500, minOrderCents: 100_000 },
          firstOrderOnly: false,
          endsOn: null,
        }),
    });
    await checkout.applyCoupon('FIXO15');
    expect(checkout.coupon.value?.code).toBe('FIXO15');
    expect(checkout.discountCents.value).toBe(0);
    expect(checkout.totalCents.value).toBe(subtotal);
    expect(checkout.couponError.value).toBe(
      `Este cupom vale para pedidos a partir de ${formatCents(100_000)}`,
    );
    expect(await checkout.submit()).toBe(TOKEN);
    expect(bodies()[0]).not.toHaveProperty('couponCode');
    expect(bodies()[0]!.expectedTotalCents).toBe(subtotal);
  });
});

describe('envio', () => {
  it('K12: o corpo leva couponCode e o total com desconto', async () => {
    const { checkout, subtotal, bodies } = await setup();
    await checkout.applyCoupon('ABC10');
    expect(await checkout.submit()).toBe(TOKEN);
    expect(bodies()[0]).toMatchObject({
      couponCode: 'ABC10',
      expectedTotalCents: subtotal - Math.floor(subtotal / 10),
    });
  });

  it('K13: 422 coupon_exhausted tira o cupom, avisa e não reenvia', async () => {
    const { checkout, bodies } = await setup({ orders: () => apiError(422, 'coupon_exhausted') });
    await checkout.applyCoupon('ABC10');
    expect(await checkout.submit()).toBeNull();
    expect(checkout.coupon.value).toBeNull();
    expect(loadCoupon()).toBeNull();
    expect(useCartStore().couponCode).toBeNull();
    expect(checkout.couponError.value).toBe('Este cupom esgotou');
    expect(checkout.notice.value).toBe('O cupom não pôde ser usado. Confira o total.');
    expect(bodies()).toHaveLength(1);
  });

  it('K14: pedido gravado tira o cupom do aparelho', async () => {
    const { checkout } = await setup();
    await checkout.applyCoupon('ABC10');
    expect(loadCoupon()).toBe('ABC10');
    expect(await checkout.submit()).toBe(TOKEN);
    expect(loadCoupon()).toBeNull();
  });
});

describe('open e telefone', () => {
  it('K15: com código salvo aplica sozinho; se a prévia recusa, o código sai e a mensagem aparece', async () => {
    const ok = await setup({ saved: 'ABC10' });
    await ok.checkout.open();
    expect(ok.checkout.coupon.value?.code).toBe('ABC10');
    expect(ok.checks()).toHaveLength(1);

    setActivePinia(createPinia());
    localStorage.clear();
    const refused = await setup({ saved: 'VELHO', check: () => apiError(422, 'coupon_expired') });
    await refused.checkout.open();
    expect(refused.checkout.coupon.value).toBeNull();
    expect(loadCoupon()).toBeNull();
    expect(refused.checkout.couponError.value).toBe('Este cupom expirou');
  });

  it('sem código salvo, o open não chama a prévia', async () => {
    const { checkout, checks } = await setup();
    await checkout.open();
    expect(checks()).toHaveLength(0);
  });

  it('K16: telefone novo e completo confere de novo; recusa tira o cupom', async () => {
    let answer: () => Response | Promise<Response> = () => json(percent());
    const { checkout, checks } = await setup({ check: () => answer() });
    await checkout.applyCoupon('ABC10');
    expect(checks()).toHaveLength(1);

    // Pela metade: nada. Completo e igual ao conferido: nada.
    checkout.form.phone = '(11) 9123';
    await nextTick();
    expect(checks()).toHaveLength(1);

    answer = () => json(percent());
    checkout.form.phone = '(21) 99999-0000';
    await vi.waitFor(() => expect(checks()).toHaveLength(2));
    expect(checks()[1]).toEqual({ code: 'ABC10', phone: '21999990000' });
    expect(checkout.coupon.value).not.toBeNull();

    answer = () => apiError(422, 'coupon_phone_limit');
    checkout.form.phone = '(31) 98888-0000';
    await vi.waitFor(() => expect(checkout.coupon.value).toBeNull());
    expect(checks()[2]).toEqual({ code: 'ABC10', phone: '31988880000' });
    expect(checkout.couponError.value).toBe('Você já usou este cupom');
    expect(loadCoupon()).toBeNull();
  });
});
