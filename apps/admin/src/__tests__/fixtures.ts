import { ApiError, type ApiErrorCode } from '@foodflow/api-client';
import {
  DEFAULT_THEME,
  ROLE_PERMISSIONS,
  type Appearance,
  type MeResult,
  type Role,
  type StaffCoupon,
  type StaffOrder,
  type Unit,
} from '@foodflow/contracts';

export const COMPANY = { id: 'tenant-1', name: 'Forno Alto', slug: 'forno-alto' };
const membership = (tenantId: string, tenantName: string, role: Role) => ({
  tenantId,
  tenantName,
  role,
});

/** O que o /me devolve para quem tem uma empresa ativa. */
export function meAs(role: Role = 'owner', overrides: Partial<MeResult> = {}): MeResult {
  return {
    account: { id: 'account-1', email: 'dono@forno-alto.test', name: 'Dono' },
    memberships: [membership(COMPANY.id, COMPANY.name, role)],
    activeTenant: COMPANY,
    role,
    permissions: [...ROLE_PERMISSIONS[role]],
    unitScope: 'all',
    ...overrides,
  };
}

export const twoCompanies = [
  membership(COMPANY.id, COMPANY.name, 'owner'),
  membership('tenant-2', 'Nonna Verde', 'manager'),
];

/** Logado, mas ainda sem empresa escolhida. */
export const meWithoutCompany = (memberships = twoCompanies): MeResult =>
  meAs('owner', {
    memberships,
    activeTenant: null,
    role: null,
    permissions: [],
    unitScope: null,
  });

export const apiError = (status: number, code: ApiErrorCode, details?: ApiError['details']) =>
  new ApiError({ status, code, message: `erro ${code}`, details });

export const unit = (overrides: Partial<Unit> = {}): Unit => ({
  id: 'unit-1',
  name: 'Matriz',
  phone: null,
  addressLine: null,
  address: null,
  isOpen: false,
  status: {
    open: false,
    paused: false,
    closesAt: null,
    opensAt: null,
    timeZone: 'America/Sao_Paulo',
  },
  pausedUntil: null,
  version: 1,
  createdAt: '2026-01-01T12:00:00.000Z',
  updatedAt: '2026-01-01T12:00:00.000Z',
  ...overrides,
});

let orderSeq = 0;

/** Um pedido do painel; o id e o número mudam a cada chamada. */
export function staffOrder(overrides: Partial<StaffOrder> = {}): StaffOrder {
  orderSeq += 1;
  return {
    id: `00000000-0000-4000-8000-${String(orderSeq).padStart(12, '0')}`,
    unitId: 'unit-1',
    number: orderSeq,
    version: 1,
    status: 'pending',
    paymentStatus: 'pending',
    fulfillment: 'pickup',
    neighborhoodName: null,
    customer: { name: 'Maria Souza', phone: '11987654321' },
    addressLine: null,
    addressDetails: null,
    postalCode: null,
    notes: null,
    items: [],
    subtotalCents: 4990,
    deliveryFeeCents: 0,
    couponCode: null,
    discountCents: 0,
    totalCents: 4990,
    paymentMethod: 'cash',
    changeForCents: null,
    pixPayload: null,
    minutes: { min: 20, max: 30 },
    statusReason: null,
    createdAt: '2026-12-04T12:00:00.000Z',
    acceptedAt: null,
    autoCancelAt: null,
    finishedAt: null,
    paidAt: null,
    updatedAt: '2026-12-04T12:00:00.000Z',
    unit: { name: 'Matriz', phone: null },
    ...overrides,
  };
}

type StaffItem = StaffOrder['items'][number];
type PizzaItem = Extract<StaffItem, { kind: 'pizza' }>;
type ProductItem = Extract<StaffItem, { kind: 'product' }>;

/** Um item de pizza de um sabor só (Calabresa, Grande), sem adicional. */
export function staffPizzaItem(overrides: Partial<PizzaItem> = {}): PizzaItem {
  return {
    kind: 'pizza',
    position: 0,
    quantity: 1,
    name: 'Pizza',
    sizeName: 'Grande',
    unitPriceCents: 6490,
    totalCents: 6490,
    notes: null,
    quote: {
      pricingRule: 'highest',
      baseCents: 6490,
      optionsCents: 0,
      unitPriceCents: 6490,
      totalCents: 6490,
      summary: 'Calabresa',
      fractions: [
        {
          position: 0,
          flavorId: '00000000-0000-4000-8000-0000000000a1',
          flavorName: 'Calabresa',
          label: '1/1',
        },
      ],
      options: [],
    },
    ...overrides,
  };
}

/** Um item de produto (Coca-Cola, 2 L), sem adicional. */
export function staffProductItem(overrides: Partial<ProductItem> = {}): ProductItem {
  return {
    kind: 'product',
    position: 0,
    quantity: 1,
    name: 'Coca-Cola',
    sizeName: null,
    unitPriceCents: 1400,
    totalCents: 1400,
    notes: null,
    quote: {
      productId: '00000000-0000-4000-8000-0000000000b1',
      productName: 'Coca-Cola',
      variantId: '00000000-0000-4000-8000-0000000000b2',
      variantName: '2 L',
      options: [],
      unitPriceCents: 1400,
      totalCents: 1400,
      summary: 'Coca-Cola · 2 L',
    },
    ...overrides,
  };
}

export const appearance = (overrides: Partial<Appearance> = {}): Appearance => ({
  theme: { ...DEFAULT_THEME },
  logoUrl: null,
  coverUrl: null,
  version: 0,
  ...overrides,
});

export const staffCoupon = (over: Partial<StaffCoupon> = {}): StaffCoupon => ({
  id: '00000000-0000-4000-8000-0000000000c1',
  code: 'ABC10',
  rule: { kind: 'percent', percent: 10, minOrderCents: 0 },
  startsOn: null,
  endsOn: null,
  maxUses: null,
  maxUsesPerPhone: null,
  firstOrderOnly: false,
  active: true,
  featured: false,
  uses: 0,
  situation: 'active',
  version: 1,
  ...over,
});
