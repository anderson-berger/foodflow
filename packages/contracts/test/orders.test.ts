// Contratos do pedido (spec 006, seção 8; tarefa pedidos/contratos).
import { describe, expect, it } from 'vitest';
import {
  ERRORS,
  ORDER_STATUSES,
  PlaceOrderInput,
  ROLE_PERMISSIONS,
  SetOrderStatusInput,
  TrackingToken,
  nextStatuses,
  permissionFor,
  type OrderStatus,
  type Permission,
  type Role,
} from '../src/index.js';

const ID = '01a227dd-5ac1-7f50-8e7d-ff8cacfb1150';

const item = {
  kind: 'item',
  input: { kind: 'variant', productId: ID, variantId: ID, quantity: 1 },
};
const order = {
  idempotencyKey: ID,
  trackingToken: 'A'.repeat(43),
  unitId: ID,
  customer: { name: 'Maria', phone: '11987654321' },
  fulfillment: { type: 'pickup' },
  payment: { method: 'pix' },
  items: [item],
  expectedTotalCents: 3000,
};
const address = {
  postalCode: '01310-100',
  street: 'Rua das Flores',
  number: '10',
  district: 'Centro',
  city: 'São Paulo',
  state: 'SP',
};
const delivery = { type: 'delivery', neighborhoodId: ID, address };

const parse = (over: Record<string, unknown>) => PlaceOrderInput.safeParse({ ...order, ...over });

describe('PlaceOrderInput', () => {
  it('Q1: aceita retirada em Pix com um produto', () => {
    expect(PlaceOrderInput.safeParse(order).success).toBe(true);
  });

  it('Q2: normaliza o telefone e recusa o curto', () => {
    const ok = parse({ customer: { name: 'Maria', phone: '(11) 98765-4321' } });
    expect(ok.success && ok.data.customer.phone).toBe('11987654321');
    expect(parse({ customer: { name: 'Maria', phone: '123' } }).success).toBe(false);
  });

  it('Q3: recusa endereço na retirada', () => {
    expect(parse({ fulfillment: { type: 'pickup', address } }).success).toBe(false);
  });

  it('Q4: troco só no dinheiro', () => {
    expect(parse({ payment: { method: 'pix', changeForCents: 5000 } }).success).toBe(false);
    expect(parse({ payment: { method: 'cash', changeForCents: 5000 } }).success).toBe(true);
  });

  it('Q5: recusa itens vazios e 31 itens', () => {
    expect(parse({ items: [] }).success).toBe(false);
    expect(parse({ items: Array(31).fill(item) }).success).toBe(false);
  });

  it('Q6: entrega pede rua, número, bairro, cidade e UF; bairro da loja pode ser null', () => {
    expect(
      parse({ fulfillment: { ...delivery, address: { ...address, street: '' } } }).success,
    ).toBe(false);
    expect(parse({ fulfillment: { ...delivery, neighborhoodId: null } }).success).toBe(true);
  });
});

describe('PlaceOrderInput: endereço de entrega (spec 025)', () => {
  const withAddress = (over: Record<string, unknown>) =>
    parse({ fulfillment: { ...delivery, address: { ...address, ...over } } });

  it('E1: o CEP é opcional e sai com 8 dígitos', () => {
    const noCep: Record<string, string> = { ...address };
    delete noCep.postalCode;
    expect(parse({ fulfillment: { ...delivery, address: noCep } }).success).toBe(true);
    const ok = withAddress({});
    expect(ok.success && ok.data.fulfillment).toMatchObject({
      address: { postalCode: '01310100' },
    });
  });

  it.each(['street', 'number', 'district', 'city', 'state'])('E2: %s é obrigatório', (field) => {
    expect(withAddress({ [field]: '' }).success).toBe(false);
    expect(withAddress({ [field]: undefined }).success).toBe(false);
  });

  it('E3: complemento opcional; UF em maiúsculas; CEP inválido é recusado', () => {
    expect(withAddress({ complement: 'Apto 4' }).success).toBe(true);
    const ok = withAddress({ state: 'sp' });
    expect(ok.success && ok.data.fulfillment).toMatchObject({ address: { state: 'SP' } });
    expect(withAddress({ postalCode: '123' }).success).toBe(false);
  });

  it('E4: o texto antigo (addressLine) não vale mais na entrega', () => {
    expect(
      parse({ fulfillment: { type: 'delivery', neighborhoodId: ID, addressLine: 'Rua A, 1' } })
        .success,
    ).toBe(false);
  });
});

describe('SetOrderStatusInput', () => {
  const base = { version: 1 };

  it('Q7: rejeitar e cancelar pedem motivo de 3+ caracteres', () => {
    for (const to of ['rejected', 'cancelled']) {
      expect(SetOrderStatusInput.safeParse({ ...base, to }).success).toBe(false);
      expect(SetOrderStatusInput.safeParse({ ...base, to, reason: 'ab' }).success).toBe(false);
      expect(SetOrderStatusInput.safeParse({ ...base, to, reason: 'Fora da área' }).success).toBe(
        true,
      );
    }
  });

  it('Q8: prazo só ao aceitar, com mínimo até o máximo', () => {
    const minutes = { min: 30, max: 45 };
    const bad = { min: 70, max: 45 };
    expect(SetOrderStatusInput.safeParse({ ...base, to: 'preparing', minutes }).success).toBe(
      false,
    );
    expect(SetOrderStatusInput.safeParse({ ...base, to: 'accepted', minutes }).success).toBe(true);
    expect(SetOrderStatusInput.safeParse({ ...base, to: 'accepted', minutes: bad }).success).toBe(
      false,
    );
  });
});

describe('nextStatuses', () => {
  const next = (status: OrderStatus, fulfillment: 'delivery' | 'pickup') =>
    nextStatuses({ status, fulfillment });

  it('Q9: segue a tabela de S1 e pending não leva a cancelled', () => {
    for (const f of ['delivery', 'pickup'] as const) {
      expect(next('pending', f)).toEqual(['accepted', 'rejected']);
      expect(next('accepted', f)).toEqual(['preparing', 'cancelled']);
      expect(next('ready', f)).toEqual(['completed', 'cancelled']);
      expect(next('out_for_delivery', f)).toEqual(['completed', 'cancelled']);
      for (const final of ['completed', 'rejected', 'cancelled'] as const) {
        expect(next(final, f)).toEqual([]);
      }
    }
    expect(next('preparing', 'delivery')).toEqual(['out_for_delivery', 'cancelled']);
    expect(next('preparing', 'pickup')).toEqual(['ready', 'cancelled']);
    expect(ORDER_STATUSES).toHaveLength(8);
  });
});

describe('permissionFor', () => {
  it('Q10: avançar da cozinha é orders.advance; o resto é orders.manage', () => {
    for (const to of ORDER_STATUSES) {
      const advance = to === 'preparing' || to === 'ready' || to === 'out_for_delivery';
      expect(permissionFor(to)).toBe(advance ? 'orders.advance' : 'orders.manage');
    }
  });
});

describe('permissões do pedido', () => {
  const who = (permission: Permission) =>
    (Object.keys(ROLE_PERMISSIONS) as Role[]).filter((r) =>
      ROLE_PERMISSIONS[r].includes(permission),
    );

  it('Q11: orders.read e orders.advance; orders.manage sem a cozinha; courier nenhuma', () => {
    expect(who('orders.read')).toEqual(['owner', 'manager', 'attendant', 'kitchen', 'support']);
    expect(who('orders.advance')).toEqual(['owner', 'manager', 'attendant', 'kitchen', 'support']);
    expect(who('orders.manage')).toEqual(['owner', 'manager', 'attendant', 'support']);
    expect(ROLE_PERMISSIONS.courier).toEqual([]);
  });
});

describe('TrackingToken', () => {
  it('Q12: 43 caracteres base64url passa; 42 e "+" falham', () => {
    expect(TrackingToken.safeParse('A'.repeat(43)).success).toBe(true);
    expect(TrackingToken.safeParse('a-_'.repeat(14) + 'A').success).toBe(true);
    expect(TrackingToken.safeParse('A'.repeat(42)).success).toBe(false);
    expect(TrackingToken.safeParse('A'.repeat(42) + '+').success).toBe(false);
  });
});

describe('erros do pedido', () => {
  it('Q13: os 9 códigos novos são 422', () => {
    const codes = [
      'store_closed',
      'unit_not_found',
      'fulfillment_unavailable',
      'neighborhood_not_found',
      'payment_method_unavailable',
      'below_min_order',
      'change_too_small',
      'order_total_changed',
      'order_transition_invalid',
    ] as const;
    for (const code of codes) expect(ERRORS[code].status).toBe(422);
  });
});

describe('PlaceOrderInput: o que o banco recusaria', () => {
  it('o mínimo conta caracteres, como o length() do Postgres', () => {
    expect(parse({ customer: { name: '😀', phone: '11987654321' } }).success).toBe(false);
    expect(parse({ customer: { name: '😀😀', phone: '11987654321' } }).success).toBe(true);
    expect(
      parse({ fulfillment: { ...delivery, address: { ...address, number: '' } } }).success,
    ).toBe(false);
  });

  it('recusa Unicode quebrado na observação do item', () => {
    const broken = { ...item, input: { ...item.input, notes: 'sem cebola \ud800' } };
    const ok = { ...item, input: { ...item.input, notes: 'sem cebola 😀' } };
    expect(parse({ items: [broken] }).success).toBe(false);
    expect(parse({ items: [ok] }).success).toBe(true);
  });
});
