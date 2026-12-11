// O cupom na página /checkout (008, loja/cupom-checkout: L1 a L5). Só o fetch é falso.
import { DEFAULT_THEME, type MenuItemInput, type PublicStore } from '@foodflow/contracts';
import { quoteItem } from '@foodflow/menu-pricing';
import { formatCents, useCartStore } from '@foodflow/store-core';
import { DEMO_MENU, FORNO_ALTO_STORE, MENU_ID } from '@foodflow/store-core/testing';
import { createPinia, setActivePinia } from 'pinia';
import type { App as VueApp } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AppRoot from '../App.vue';
import { all, apiError, fakeApi, get, json, mountPage, settle, text } from './helpers';

const STORE_PATH = '/by-host/forno-alto.loja.localhost';
const TOKEN = 'A'.repeat(43);

const unit = (): PublicStore['units'][number] => ({
  ...structuredClone(FORNO_ALTO_STORE.units[0]!),
  pickup: { enabled: true, minutes: { min: 20, max: 30 } },
  payments: { cash: false, pix: true, credit: false, debit: false, mealVoucher: false },
});

const COUPON = {
  code: 'ABC10',
  rule: { kind: 'percent', percent: 10, minOrderCents: 0 },
  firstOrderOnly: false,
  endsOn: null,
};

/** O text() troca o espaço sem quebra do formatCents por espaço comum. */
const money = (cents: number) => formatCents(cents).replace(/\s/g, ' ');

let app: VueApp | undefined;

function addPizza() {
  const input: MenuItemInput = {
    kind: 'sized',
    sizeId: MENU_ID.media,
    parts: [{ position: 0, productId: MENU_ID.calabresa }],
    options: [{ itemId: MENU_ID.semBorda }],
    quantity: 1,
  };
  const result = quoteItem(DEMO_MENU, input);
  if (!result.ok) throw new Error(result.error);
  useCartStore().addItem(input, result.quote);
  return result.quote.totalCents;
}

interface Routes {
  check?: () => Response | Promise<Response>;
  orders?: () => Response | Promise<Response>;
}

async function open({ check = () => json(COUPON), orders }: Routes = {}) {
  const fetch = fakeApi({
    [STORE_PATH]: () =>
      json({
        storeName: 'Forno Alto',
        appearance: { theme: DEFAULT_THEME, logoUrl: null, coverUrl: null },
        featuredCoupon: null,
        units: [unit()],
      }),
    '/menu': () => json(DEMO_MENU),
    '/coupons/check': check,
    '/orders': orders ?? (() => json({ number: 7, trackingToken: TOKEN }, 201)),
  });
  const mounted = await mountPage(AppRoot, { path: '/checkout' });
  app = mounted.app;
  await settle();
  await settle();
  const posts = () => fetch.mock.calls.filter(([url]) => url.endsWith('/orders'));
  return { fetch, posts };
}

function type(name: string, value: string) {
  const field = get(`[name="${name}"]`) as HTMLInputElement;
  field.value = value;
  field.dispatchEvent(new Event('input'));
}
const button = (label: string) =>
  all('button').find((element) => text(element).startsWith(label)) as HTMLButtonElement | undefined;
const submitButton = () => get('button[type="submit"]') as HTMLButtonElement;

async function apply(code: string) {
  type('coupon', code);
  await settle();
  button('Aplicar')!.click();
  await settle();
  await settle();
}

let warnings: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  warnings = vi.spyOn(console, 'warn');
  setActivePinia(createPinia());
});
afterEach(() => {
  app?.unmount();
  app = undefined;
  document.body.innerHTML = '';
  expect(warnings).not.toHaveBeenCalled();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('cupom no checkout', () => {
  it('L1: digitar abc10 e aplicar mostra o chip, o desconto e o total', async () => {
    const subtotal = addPizza();
    await open();
    await apply('abc10');

    expect(all('[name="coupon"]')).toHaveLength(0);
    const summary = text(get('section.summary'));
    expect(summary).toContain('ABC10');
    expect(button('Remover')?.getAttribute('aria-label')).toBe('Remover o cupom ABC10');
    expect(summary).toContain('Desconto (ABC10)');
    expect(summary).toContain(`− ${money(Math.floor(subtotal / 10))}`);
    expect(text(submitButton())).toContain(money(subtotal - Math.floor(subtotal / 10)));
  });

  it('L2: remover devolve o campo e o total', async () => {
    const subtotal = addPizza();
    await open();
    await apply('ABC10');
    button('Remover')!.click();
    await settle();

    expect(all('[name="coupon"]')).toHaveLength(1);
    expect(text(get('section.summary'))).not.toContain('Desconto');
    expect(text(submitButton())).toContain(money(subtotal));
  });

  it('L3: prévia recusada mostra a mensagem e nenhum chip', async () => {
    addPizza();
    await open({ check: () => apiError(422, 'coupon_not_found') });
    await apply('ABC10');

    expect(text(get('section.summary'))).toContain('Cupom inválido');
    expect(button('Remover')).toBeUndefined();
    expect(all('[name="coupon"]')).toHaveLength(1);
  });

  it('L4: envio recusado tira o chip, avisa e não reenvia', async () => {
    const subtotal = addPizza();
    const { posts } = await open({ orders: () => apiError(422, 'coupon_expired') });
    await apply('ABC10');
    type('name', 'Maria Souza');
    type('phone', '11987654321');
    await settle();
    submitButton().click();
    await settle();
    await settle();

    expect(posts()).toHaveLength(1);
    expect(button('Remover')).toBeUndefined();
    expect(text()).toContain('Este cupom expirou');
    expect(text(submitButton())).toContain('Confirmar pedido');
    expect(text(submitButton())).toContain(money(subtotal));
  });

  it('L5: com o código salvo, o chip aparece sozinho', async () => {
    addPizza();
    useCartStore().setCoupon('ABC10');
    await open();

    expect(button('Remover')).toBeDefined();
    expect(text(get('section.summary'))).toContain('Desconto (ABC10)');
  });
});
