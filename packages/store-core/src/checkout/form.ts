// O formulário do checkout, a validação e a montagem da entrada do pedido (spec 006, 10.2).
import { ERRORS, PlaceOrderInput, type PaymentMethod } from '@foodflow/contracts';
import type { z } from 'zod';
import type { CartItem } from '../cart/cart.js';
import type { Attempt } from './attempt.js';
import { feeCents, totalCents, type FulfillmentType, type StoreUnit } from './options.js';

export const MAX_ITEMS = 30;

export interface CheckoutForm {
  name: string;
  phone: string;
  fulfillment: FulfillmentType | null;
  neighborhoodId: string | null;
  /** CEP como o cliente digita ("00000-000"); vazio quando ele não sabe o CEP. */
  postalCode: string;
  street: string;
  number: string;
  complement: string;
  /** O bairro como texto livre; a área da taxa é o `neighborhoodId`. */
  district: string;
  city: string;
  state: string;
  paymentMethod: PaymentMethod | null;
  /** "Não preciso de troco". */
  noChange: boolean;
  /** "Troco para", em reais, como o cliente digitou. */
  changeFor: string;
  notes: string;
}

export type FormField =
  | 'name'
  | 'phone'
  | 'fulfillment'
  | 'neighborhoodId'
  | 'postalCode'
  | 'street'
  | 'number'
  | 'complement'
  | 'district'
  | 'city'
  | 'state'
  | 'paymentMethod'
  | 'changeFor'
  | 'notes'
  | 'items';
export type FormErrors = Partial<Record<FormField, string>>;

export const emptyForm = (): CheckoutForm => ({
  name: '',
  phone: '',
  fulfillment: null,
  neighborhoodId: null,
  postalCode: '',
  street: '',
  number: '',
  complement: '',
  district: '',
  city: '',
  state: '',
  paymentMethod: null,
  noChange: false,
  changeFor: '',
  notes: '',
});

/** "(11) 98765-4321" enquanto o cliente digita; só os 11 primeiros dígitos contam. */
export function maskPhone(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 11);
  if (digits.length <= 2) return digits.length === 0 ? '' : `(${digits}`;
  const split = digits.length > 10 ? 7 : 6;
  const head = `(${digits.slice(0, 2)}) ${digits.slice(2, split)}`;
  return digits.length > split ? `${head}-${digits.slice(split)}` : head;
}

/** "01310-100" enquanto o cliente digita; só os 8 primeiros dígitos contam. */
export function maskPostalCode(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 8);
  return digits.length > 5 ? `${digits.slice(0, 5)}-${digits.slice(5)}` : digits;
}

/** Os 8 dígitos do CEP, se ele está completo; senão null. */
export function completePostalCode(value: string): string | null {
  const digits = value.replace(/\D/g, '');
  return digits.length === 8 ? digits : null;
}

/** "100" ou "100,00" (ou com ponto) em centavos; null se não for um valor. */
export function parseReais(text: string): number | null {
  const match = /^(\d{1,7})(?:[.,](\d{1,2}))?$/.exec(text.trim());
  if (!match) return null;
  const cents = Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'));
  return cents > 0 ? cents : null;
}

type ChosenForm = CheckoutForm & { fulfillment: FulfillmentType; paymentMethod: PaymentMethod };

const subtotalOf = (items: readonly CartItem[]) =>
  items.reduce((sum, item) => sum + item.quote.totalCents, 0);

/** O corpo do POST. Os itens vão só com o input, nunca com o preço. */
export function toPlaceOrderInput(
  form: ChosenForm,
  items: readonly CartItem[],
  attempt: Attempt,
  unit: StoreUnit,
  coupon?: { code: string; discountCents: number },
): z.input<typeof PlaceOrderInput> {
  const postalCode = completePostalCode(form.postalCode);
  const complement = form.complement.trim();
  const notes = form.notes.trim();
  const changeFor =
    form.paymentMethod === 'cash' && !form.noChange ? parseReais(form.changeFor) : null;
  return {
    idempotencyKey: attempt.idempotencyKey,
    trackingToken: attempt.trackingToken,
    unitId: unit.id,
    customer: { name: form.name, phone: form.phone },
    fulfillment:
      form.fulfillment === 'pickup'
        ? { type: 'pickup' }
        : {
            type: 'delivery',
            neighborhoodId: unit.delivery.mode === 'fixed' ? null : form.neighborhoodId,
            address: {
              // CEP incompleto não vai: validateForm o recusa antes.
              ...(postalCode ? { postalCode } : {}),
              street: form.street,
              number: form.number,
              ...(complement ? { complement } : {}),
              district: form.district,
              city: form.city,
              state: form.state,
            },
          },
    payment:
      form.paymentMethod === 'cash'
        ? { method: 'cash', changeForCents: changeFor }
        : { method: form.paymentMethod },
    ...(notes ? { notes } : {}),
    items: items.map((item) => ({ kind: 'item' as const, input: item.input })),
    ...(coupon ? { couponCode: coupon.code } : {}),
    expectedTotalCents: totalCents(
      subtotalOf(items),
      feeCents(unit, form.fulfillment, form.neighborhoodId),
      coupon?.discountCents ?? 0,
    ),
  };
}

type MessageField = Extract<
  FormField,
  | 'name'
  | 'phone'
  | 'postalCode'
  | 'street'
  | 'number'
  | 'complement'
  | 'district'
  | 'city'
  | 'state'
  | 'notes'
  | 'items'
  | 'neighborhoodId'
>;

const MESSAGES: Record<MessageField, string> = {
  name: 'Informe seu nome, de 2 a 80 letras',
  phone: 'Informe o telefone com DDD',
  postalCode: 'CEP com 8 dígitos. Se não sabe, toque em "Não sei o CEP"',
  street: 'Informe a rua',
  number: 'Informe o número',
  complement: 'No máximo 80 caracteres',
  district: 'Informe o bairro',
  city: 'Informe a cidade',
  state: 'UF com 2 letras',
  notes: 'No máximo 280 caracteres',
  items: `O pedido leva de 1 a ${MAX_ITEMS} itens`,
  neighborhoodId: 'Escolha o bairro',
};

const FIELD_OF_PATH: Record<string, MessageField> = {
  'customer.name': 'name',
  'customer.phone': 'phone',
  'fulfillment.neighborhoodId': 'neighborhoodId',
  'fulfillment.address.postalCode': 'postalCode',
  'fulfillment.address.street': 'street',
  'fulfillment.address.number': 'number',
  'fulfillment.address.complement': 'complement',
  'fulfillment.address.district': 'district',
  'fulfillment.address.city': 'city',
  'fulfillment.address.state': 'state',
  notes: 'notes',
  items: 'items',
};

// Só o formato precisa de um valor qualquer; ele nunca vai ao servidor.
const PLACEHOLDER_ATTEMPT: Attempt = {
  idempotencyKey: '00000000-0000-4000-8000-000000000000',
  trackingToken: 'A'.repeat(43),
};

/** Uma mensagem por campo com problema. Vazio quer dizer que o pedido pode ir. */
export function validateForm(
  form: CheckoutForm,
  items: readonly CartItem[],
  unit: StoreUnit,
  discountCents = 0,
): FormErrors {
  const errors: FormErrors = {};
  if (!form.fulfillment) errors.fulfillment = 'Escolha entrega ou retirada';
  if (!form.paymentMethod) errors.paymentMethod = 'Escolha a forma de pagamento';

  // Escolhas que faltam já têm mensagem; o resto é conferido com valores no lugar delas.
  const chosen: ChosenForm = {
    ...form,
    fulfillment: form.fulfillment ?? 'pickup',
    paymentMethod: form.paymentMethod ?? 'pix',
  };
  const parsed = PlaceOrderInput.safeParse(
    toPlaceOrderInput(chosen, items, PLACEHOLDER_ATTEMPT, unit),
  );
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const field =
        FIELD_OF_PATH[issue.path.slice(0, 3).join('.')] ??
        FIELD_OF_PATH[issue.path.slice(0, 2).join('.')] ??
        FIELD_OF_PATH[String(issue.path[0])];
      if (field && !errors[field]) errors[field] = MESSAGES[field];
    }
  }

  const typedCep = form.postalCode.replace(/\D/g, '');
  if (form.fulfillment === 'delivery' && typedCep !== '' && typedCep.length !== 8) {
    errors.postalCode = MESSAGES.postalCode;
  }
  if (
    form.fulfillment === 'delivery' &&
    unit.delivery.mode === 'neighborhoods' &&
    !form.neighborhoodId
  ) {
    errors.neighborhoodId = MESSAGES.neighborhoodId;
  }
  if (items.length > MAX_ITEMS) errors.items = MESSAGES.items;

  if (form.paymentMethod === 'cash' && !form.noChange) {
    const change = parseReais(form.changeFor);
    const total = totalCents(
      subtotalOf(items),
      feeCents(unit, form.fulfillment, form.neighborhoodId),
      discountCents,
    );
    if (change === null) {
      errors.changeFor = 'Informe o valor, como 100 ou 100,00, ou marque "Não preciso de troco"';
    } else if (change < total) {
      errors.changeFor = ERRORS.change_too_small.message;
    }
  }
  return errors;
}
