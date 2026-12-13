// As regras puras do checkout (spec 006, 10.2): opções, valores, formulário e entrada do pedido.
import { PlaceOrderInput, TrackingToken } from '@foodflow/contracts';
import type { MenuItemInput } from '@foodflow/contracts';
import { quoteItem } from '@foodflow/menu-pricing';
import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it } from 'vitest';
import { useCartStore, type CartItem } from '../src/index.js';
import { newTrackingToken, useAttemptStore } from '../src/checkout/attempt.js';
import {
  emptyForm,
  maskPhone,
  maskPostalCode,
  parseReais,
  toPlaceOrderInput,
  validateForm,
  type CheckoutForm,
} from '../src/checkout/form.js';
import {
  feeCents,
  fulfillmentOptions,
  paymentOptions,
  shortfallCents,
  totalCents,
  type StoreUnit,
} from '../src/checkout/options.js';
import { addOrder, findOrder, loadOrders } from '../src/checkout/orders-storage.js';
import { loadCustomer, saveCustomer } from '../src/checkout/customer-storage.js';
import { DEMO_MENU, FORNO_ALTO_STORE, MENU_ID } from '../testing/index.js';

const NEIGHBORHOOD = '00000000-0000-7000-8000-000000000501';

function unitWith(changes: Partial<StoreUnit>): StoreUnit {
  return { ...structuredClone(FORNO_ALTO_STORE.units[0]!), ...changes };
}

const byNeighborhood = unitWith({
  delivery: {
    mode: 'neighborhoods',
    feeCents: null,
    neighborhoods: [{ id: NEIGHBORHOOD, name: 'Centro', feeCents: 700 }],
    minutes: { min: 40, max: 60 },
  },
  pickup: { enabled: true, minutes: { min: 20, max: 30 } },
  minOrderCents: 2000,
  payments: { cash: true, pix: true, credit: false, debit: false, mealVoucher: true },
});
const pickupOnly = unitWith({
  pickup: { enabled: true, minutes: { min: 20, max: 30 } },
  payments: { cash: false, pix: true, credit: false, debit: false, mealVoucher: false },
});
const fixed = unitWith({
  delivery: { mode: 'fixed', feeCents: 500, neighborhoods: [], minutes: { min: 40, max: 60 } },
  payments: { cash: true, pix: true, credit: false, debit: false, mealVoucher: true },
});

let items: CartItem[];
beforeEach(() => {
  setActivePinia(createPinia());
  const cart = useCartStore();
  const sized: MenuItemInput = {
    kind: 'sized',
    sizeId: MENU_ID.media,
    parts: [{ position: 0, productId: MENU_ID.calabresa }],
    options: [{ itemId: MENU_ID.semBorda }],
    quantity: 1,
  };
  const variant: MenuItemInput = {
    kind: 'variant',
    productId: MENU_ID.coca,
    variantId: MENU_ID.cocaLata,
    options: [],
    quantity: 2,
  };
  const sizedQuote = quoteItem(DEMO_MENU, sized);
  const variantQuote = quoteItem(DEMO_MENU, variant);
  if (!sizedQuote.ok || !variantQuote.ok) throw new Error('fixture');
  cart.addItem(sized, sizedQuote.quote);
  cart.addItem(variant, variantQuote.quote);
  items = [...cart.items];
});

function formFor(unit: StoreUnit, changes: Partial<CheckoutForm> = {}): CheckoutForm {
  return {
    ...emptyForm(),
    name: 'Maria Souza',
    phone: '(11) 98765-4321',
    fulfillment: 'delivery',
    neighborhoodId: unit.delivery.mode === 'neighborhoods' ? NEIGHBORHOOD : null,
    postalCode: '01310-100',
    street: 'Rua das Flores',
    number: '10',
    district: 'Centro',
    city: 'São Paulo',
    state: 'SP',
    paymentMethod: 'pix',
    ...changes,
  };
}
const chosen = (form: CheckoutForm) => ({
  ...form,
  fulfillment: form.fulfillment!,
  paymentMethod: form.paymentMethod!,
});
const attempt = { idempotencyKey: crypto.randomUUID(), trackingToken: newTrackingToken() };

describe('L1: opções', () => {
  it('entrega por bairro e retirada ligada: as duas', () => {
    expect(fulfillmentOptions(byNeighborhood)).toEqual(['delivery', 'pickup']);
  });

  it('só retirada: só ela', () => {
    expect(fulfillmentOptions(pickupOnly)).toEqual(['pickup']);
  });

  it('entrega sem prazo, sem taxa fixa ou sem bairro não é oferecida', () => {
    const delivery = byNeighborhood.delivery;
    expect(fulfillmentOptions(unitWith({ delivery: { ...delivery, minutes: null } }))).toEqual([]);
    expect(fulfillmentOptions(unitWith({ delivery: { ...delivery, neighborhoods: [] } }))).toEqual(
      [],
    );
    expect(
      fulfillmentOptions(unitWith({ delivery: { ...fixed.delivery, feeCents: null } })),
    ).toEqual([]);
  });

  it('taxa, total e mínimo', () => {
    expect(feeCents(byNeighborhood, 'delivery', null)).toBeNull();
    expect(feeCents(byNeighborhood, 'delivery', NEIGHBORHOOD)).toBe(700);
    expect(feeCents(fixed, 'delivery', null)).toBe(500);
    expect(feeCents(fixed, 'pickup', null)).toBe(0);
    expect(totalCents(4000, 700)).toBe(4700);
    // O mínimo olha o subtotal, sem a taxa.
    expect(shortfallCents(byNeighborhood, 1500)).toBe(500);
    expect(shortfallCents(byNeighborhood, 2000)).toBe(0);
  });
});

describe('L11: pagamento', () => {
  it('a unidade usa mealVoucher; o pedido leva meal_voucher', () => {
    expect(paymentOptions(byNeighborhood).map((p) => p.value)).toEqual([
      'cash',
      'pix',
      'meal_voucher',
    ]);
    const input = toPlaceOrderInput(
      chosen(formFor(byNeighborhood, { paymentMethod: 'meal_voucher' })),
      items,
      attempt,
      byNeighborhood,
    );
    expect(input.payment).toEqual({ method: 'meal_voucher' });
    expect(PlaceOrderInput.safeParse(input).success).toBe(true);
  });
});

describe('L2: toPlaceOrderInput', () => {
  it('entrega: passa no contrato, com o input dos itens, na ordem, sem preço', () => {
    const input = toPlaceOrderInput(
      chosen(formFor(byNeighborhood, { complement: '  ', notes: '' })),
      items,
      attempt,
      byNeighborhood,
    );

    expect(PlaceOrderInput.safeParse(input).success).toBe(true);
    expect(input.items).toEqual(items.map((item) => ({ kind: item.kind, input: item.input })));
    expect(JSON.stringify(input.items)).not.toMatch(/quote|totalCents|unitPriceCents|summary/);
    expect(input.fulfillment).toEqual({
      type: 'delivery',
      neighborhoodId: NEIGHBORHOOD,
      address: {
        postalCode: '01310100',
        street: 'Rua das Flores',
        number: '10',
        district: 'Centro',
        city: 'São Paulo',
        state: 'SP',
      },
    });
    expect(input).not.toHaveProperty('notes');
    expect(input.unitId).toBe(byNeighborhood.id);
    expect(input.expectedTotalCents).toBe(
      items[0]!.quote.totalCents + items[1]!.quote.totalCents + 700,
    );
  });

  it('modo fixed: neighborhoodId nulo', () => {
    const input = toPlaceOrderInput(chosen(formFor(fixed)), items, attempt, fixed);
    expect(input.fulfillment).toMatchObject({ type: 'delivery', neighborhoodId: null });
    expect(PlaceOrderInput.safeParse(input).success).toBe(true);
  });

  it('retirada: sem nenhum campo de endereço', () => {
    const input = toPlaceOrderInput(
      chosen(formFor(byNeighborhood, { fulfillment: 'pickup', notes: 'Sem cebola' })),
      items,
      attempt,
      byNeighborhood,
    );
    expect(input.fulfillment).toStrictEqual({ type: 'pickup' });
    expect(input.notes).toBe('Sem cebola');
    expect(PlaceOrderInput.safeParse(input).success).toBe(true);
    expect(input.expectedTotalCents).toBe(items[0]!.quote.totalCents + items[1]!.quote.totalCents);
  });

  it('troco: só no dinheiro; "Não preciso de troco" vai nulo', () => {
    const cash = (changes: Partial<CheckoutForm>) =>
      toPlaceOrderInput(
        chosen(formFor(byNeighborhood, { paymentMethod: 'cash', ...changes })),
        items,
        attempt,
        byNeighborhood,
      ).payment;
    expect(cash({ changeFor: '100,00' })).toEqual({ method: 'cash', changeForCents: 10000 });
    expect(cash({ noChange: true, changeFor: '100' })).toEqual({
      method: 'cash',
      changeForCents: null,
    });
    expect(
      toPlaceOrderInput(
        chosen(formFor(byNeighborhood, { paymentMethod: 'pix', changeFor: '100' })),
        items,
        attempt,
        byNeighborhood,
      ).payment,
    ).toEqual({ method: 'pix' });
  });
});

describe('validateForm', () => {
  it('formulário completo: sem erros', () => {
    expect(validateForm(formFor(byNeighborhood), items, byNeighborhood)).toEqual({});
  });

  it('uma mensagem por campo', () => {
    const errors = validateForm({ ...emptyForm(), fulfillment: 'delivery' }, items, byNeighborhood);
    expect(Object.keys(errors).sort()).toEqual([
      'city',
      'district',
      'name',
      'neighborhoodId',
      'number',
      'paymentMethod',
      'phone',
      'state',
      'street',
    ]);
  });

  it('bairro é obrigatório no modo por bairro, e a retirada dispensa o endereço', () => {
    expect(
      validateForm(formFor(byNeighborhood, { neighborhoodId: null }), items, byNeighborhood),
    ).toEqual({ neighborhoodId: 'Escolha o bairro' });
    expect(
      validateForm(
        formFor(byNeighborhood, { fulfillment: 'pickup', street: '' }),
        items,
        byNeighborhood,
      ),
    ).toEqual({});
  });

  it('P10: troco menor que o total é recusado; igual passa', () => {
    const total = items[0]!.quote.totalCents + items[1]!.quote.totalCents + 700;
    const check = (changeFor: string) =>
      validateForm(
        formFor(byNeighborhood, { paymentMethod: 'cash', changeFor }),
        items,
        byNeighborhood,
      );
    expect(check('')).toHaveProperty('changeFor');
    expect(check('abc')).toHaveProperty('changeFor');
    expect(check(String((total - 1) / 100).replace('.', ','))).toHaveProperty('changeFor');
    expect(check(String(total / 100).replace('.', ','))).toEqual({});
  });

  it('P1: mais de 30 itens', () => {
    const many = Array.from({ length: 31 }, () => items[0]!);
    expect(validateForm(formFor(byNeighborhood), many, byNeighborhood)).toHaveProperty('items');
  });
});

describe('máscara e valores digitados', () => {
  it('maskPhone', () => {
    expect(maskPhone('')).toBe('');
    expect(maskPhone('119')).toBe('(11) 9');
    expect(maskPhone('1133334444')).toBe('(11) 3333-4444');
    expect(maskPhone('11987654321999')).toBe('(11) 98765-4321');
  });

  it('parseReais', () => {
    expect(parseReais('100')).toBe(10000);
    expect(parseReais('100,00')).toBe(10000);
    expect(parseReais('50,5')).toBe(5050);
    expect(parseReais('0')).toBeNull();
    expect(parseReais('R$ 10')).toBeNull();
    expect(parseReais('')).toBeNull();
  });
});

describe('tentativa', () => {
  it('o token passa no contrato e a tentativa se repete até ser descartada', () => {
    expect(TrackingToken.safeParse(newTrackingToken()).success).toBe(true);
    const store = useAttemptStore();
    const first = store.ensure();
    expect(store.ensure()).toBe(first);
    store.discard();
    expect(store.ensure().idempotencyKey).not.toBe(first.idempotencyKey);
  });
});

describe('CEP e endereço no formulário', () => {
  it('maskPostalCode: máscara enquanto digita, só 8 dígitos', () => {
    expect(maskPostalCode('')).toBe('');
    expect(maskPostalCode('0131')).toBe('0131');
    expect(maskPostalCode('013101')).toBe('01310-1');
    expect(maskPostalCode('01310-100999')).toBe('01310-100');
    expect(maskPostalCode('ab01310x100')).toBe('01310-100');
  });

  it('sem CEP: a entrega vale só com rua, número, bairro, cidade e UF, sem o campo postalCode', () => {
    const form = formFor(byNeighborhood, { postalCode: '', complement: ' Apto 4 ' });
    expect(validateForm(form, items, byNeighborhood)).toEqual({});
    const input = toPlaceOrderInput(chosen(form), items, attempt, byNeighborhood);
    expect(input.fulfillment).toMatchObject({
      address: { street: 'Rua das Flores', complement: 'Apto 4' },
    });
    expect(JSON.stringify(input.fulfillment)).not.toContain('postalCode');
  });

  it('CEP pela metade é recusado, com o caminho de saída', () => {
    const errors = validateForm(
      formFor(byNeighborhood, { postalCode: '01310' }),
      items,
      byNeighborhood,
    );
    expect(Object.keys(errors)).toEqual(['postalCode']);
    expect(errors.postalCode).toContain('Não sei o CEP');
  });

  it('rua em branco e UF com 3 letras caem no campo certo', () => {
    const errors = validateForm(
      formFor(byNeighborhood, { street: '  ', state: 'SPP' }),
      items,
      byNeighborhood,
    );
    expect(Object.keys(errors).sort()).toEqual(['state', 'street']);
  });
});

describe('no aparelho', () => {
  it('ff.orders.v1: até 10, o mais novo primeiro; lixo vira lista vazia', () => {
    for (let n = 1; n <= 12; n++) {
      addOrder({ token: newTrackingToken(), number: n, createdAt: 'agora' });
    }
    expect(loadOrders().map((o) => o.number)).toEqual([12, 11, 10, 9, 8, 7, 6, 5, 4, 3]);
    expect(findOrder(loadOrders()[0]!.token)?.number).toBe(12);
    localStorage.setItem('ff.orders.v1', '{lixo');
    expect(loadOrders()).toEqual([]);
  });

  it('ff.customer.v2: a retirada não apaga o endereço salvo', () => {
    const address = {
      neighborhoodId: null,
      postalCode: '01310-100',
      street: 'Rua A',
      number: '1',
      complement: 'ap 2',
      district: 'Centro',
      city: 'São Paulo',
      state: 'SP',
    };
    saveCustomer({ name: 'Ana', phone: '11999999999', address });
    saveCustomer({ name: 'Ana Maria', phone: '11999999999' });
    expect(loadCustomer()).toEqual({ name: 'Ana Maria', phone: '11999999999', address });
  });

  it('ff.customer.v1: aproveita nome e telefone, descarta o endereço em texto e apaga o v1', () => {
    localStorage.setItem(
      'ff.customer.v1',
      JSON.stringify({
        name: 'Ana',
        phone: '11999999999',
        address: { neighborhoodId: null, addressLine: 'Rua A, 1', addressDetails: '' },
      }),
    );
    expect(loadCustomer()).toEqual({ name: 'Ana', phone: '11999999999', address: null });
    expect(localStorage.getItem('ff.customer.v1')).toBeNull();
    expect(JSON.parse(localStorage.getItem('ff.customer.v2')!)).toEqual({
      name: 'Ana',
      phone: '11999999999',
      address: null,
    });
  });

  it('o v2 vale mais que o v1; lixo no v1 é ignorado', () => {
    localStorage.setItem('ff.customer.v1', '{lixo');
    expect(loadCustomer()).toBeNull();
    saveCustomer({ name: 'Bia', phone: '11888888888' });
    localStorage.setItem('ff.customer.v1', JSON.stringify({ name: 'Velho', phone: '1' }));
    expect(loadCustomer()?.name).toBe('Bia');
  });
});
