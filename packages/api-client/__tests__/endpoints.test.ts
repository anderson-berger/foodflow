// Cada função: um sucesso e um erro, com fetch falso.
import type {
  Appearance,
  StaffCoupon,
  StaffCouponList,
  AvailabilityResult,
  ImageUploadTicket,
  CatalogSettings,
  LoginResult,
  MeResult,
  Neighborhood,
  OptionGroup,
  OptionItem,
  PizzaFlavor,
  PizzaSettings,
  PizzaSize,
  PriceTier,
  ProductCategory,
  Product,
  ProductOptionGroup,
  ProductOptionItem,
  ProductVariant,
  StaffProductCatalog,
  StaffPizzaCatalog,
  PizzaItemInput,
  PizzaQuote,
  ProductItemInput,
  ProductQuote,
  PutUnitSettingsInput,
  PublicCoupon,
  PublicOrder,
  StaffOrder,
  PublicPizzaCatalog,
  PublicProductCatalog,
  PublicStore,
  Unit,
  UnitOperation,
} from '@foodflow/contracts';
import { DEFAULT_THEME } from '@foodflow/contracts';
import { describe, expect, it } from 'vitest';
import type { ApiClient } from '../src/index.js';
import { apiError, clientReturning, json, noContent } from './fake-fetch.js';

const ID = '01a227dd-5ac1-7f50-8e7d-ff8cacfb1150';

const unit: Unit = {
  id: ID,
  name: 'Matriz',
  phone: null,
  addressLine: null,
  isOpen: false,
  status: { open: false, paused: false, closesAt: null, opensAt: null },
  pausedUntil: null,
  version: 1,
  createdAt: '2026-01-01T12:00:00.000Z',
  updatedAt: '2026-01-01T12:00:00.000Z',
};
const neighborhood: Neighborhood = {
  id: ID,
  name: 'Centro',
  feeCents: 500,
  sort: 10,
  active: true,
  version: 1,
  createdAt: '2026-01-01T12:00:00.000Z',
  updatedAt: '2026-01-01T12:00:00.000Z',
};
const operation: UnitOperation = {
  status: { open: false, paused: false, closesAt: null, opensAt: null },
  shifts: [{ weekday: 0, opensAt: 1080, closesAt: 120 }],
  settings: {
    deliveryMode: 'fixed',
    deliveryFeeCents: 500,
    pickupEnabled: true,
    minOrderCents: 2000,
    deliveryMinutes: { min: 40, max: 60 },
    pickupMinutes: { min: 20, max: 30 },
    payments: { cash: true, pix: false, credit: false, debit: false, mealVoucher: false },
    pix: null,
    autoCancelMinutes: null,
    version: 1,
    createdAt: '2026-01-01T12:00:00.000Z',
    updatedAt: '2026-01-01T12:00:00.000Z',
  },
  neighborhoods: [neighborhood],
};
const putSettings: PutUnitSettingsInput = {
  deliveryMode: 'fixed',
  deliveryFeeCents: 500,
  pickupEnabled: true,
  minOrderCents: 2000,
  deliveryMinutes: { min: 40, max: 60 },
  pickupMinutes: { min: 20, max: 30 },
  payments: { cash: true, pix: false, credit: false, debit: false, mealVoucher: false },
  pix: null,
  autoCancelMinutes: null,
  version: 1,
};
const account = { id: ID, email: 'dono@forno-alto.test', name: 'Dono' };
const loginResult: LoginResult = {
  account,
  memberships: [{ tenantId: ID, tenantName: 'Forno Alto', role: 'owner' }],
};
const meResult: MeResult = {
  account,
  memberships: loginResult.memberships,
  activeTenant: null,
  role: null,
  permissions: [],
  unitScope: null,
};
const store: PublicStore = {
  storeName: 'Forno Alto',
  appearance: { theme: DEFAULT_THEME, logoUrl: null, coverUrl: null },
  featuredCoupon: null,
  units: [
    {
      id: ID,
      name: 'Matriz',
      phone: null,
      addressLine: null,
      isOpen: true,
      status: { open: true, paused: false, closesAt: null, opensAt: null },
      week: [],
      delivery: { mode: 'off', feeCents: null, neighborhoods: [], minutes: null },
      pickup: { enabled: false, minutes: null },
      minOrderCents: 0,
      payments: { cash: false, pix: false, credit: false, debit: false, mealVoucher: false },
    },
  ],
};
const catalog: PublicPizzaCatalog = {
  settings: { pricingRule: 'highest', fractionOptionPricing: 'full', allowMixedCategories: true },
  sizes: [{ id: ID, name: 'Média', diameterCm: 30, slices: 6, maxFlavors: 2 }],
  tiers: [{ id: ID, name: 'Tradicional', prices: [{ sizeId: ID, priceCents: 4990 }] }],
  flavors: [
    {
      id: ID,
      name: 'Calabresa',
      description: '',
      category: 'savory',
      tierId: ID,
      color: null,
      featured: false,
      photoUrl: null,
      soldOut: false,
    },
  ],
  optionGroups: [],
};
const pizzaItem: PizzaItemInput = {
  sizeId: ID,
  fractions: [{ position: 0, flavorId: ID }],
  options: [],
  quantity: 1,
};
const placeOrderInput = {
  idempotencyKey: '00000000-0000-4000-8000-000000000001',
  trackingToken: 'A'.repeat(43),
  unitId: ID,
  customer: { name: 'Maria Souza', phone: '11987654321' },
  fulfillment: { type: 'pickup' as const },
  payment: { method: 'pix' as const },
  items: [{ kind: 'pizza' as const, input: pizzaItem }],
  expectedTotalCents: 4990,
};
const checkCouponInput = { code: 'ABC10', phone: '11987654321' };
const publicCoupon: PublicCoupon = {
  code: 'ABC10',
  rule: { kind: 'percent', percent: 10, minOrderCents: 0 },
  firstOrderOnly: false,
  endsOn: null,
};
const placeOrderResult = { number: 7, trackingToken: 'A'.repeat(43) };
const publicOrder: PublicOrder = {
  number: 7,
  status: 'pending',
  paymentStatus: 'pending',
  fulfillment: 'pickup',
  neighborhoodName: null,
  items: [{ name: 'Calabresa', sizeName: 'Média', quantity: 1, totalCents: 4990 }],
  subtotalCents: 4990,
  deliveryFeeCents: 0,
  couponCode: null,
  discountCents: 0,
  totalCents: 4990,
  paymentMethod: 'pix',
  changeForCents: null,
  pixPayload: null,
  minutes: { min: 20, max: 30 },
  statusReason: null,
  createdAt: '2026-01-01T12:00:00.000Z',
  acceptedAt: null,
  unit: { name: 'Matriz', phone: null },
};
const staffOrder: StaffOrder = {
  ...publicOrder,
  id: ID,
  unitId: ID,
  version: 1,
  customer: { name: 'Maria Souza', phone: '11987654321' },
  addressLine: null,
  addressDetails: null,
  notes: null,
  items: [],
  autoCancelAt: null,
  finishedAt: null,
  paidAt: null,
  updatedAt: '2026-01-01T12:00:00.000Z',
};
const staffOrderList = { orders: [staffOrder], cursor: '2026-01-01T12:00:04.000Z' };
const productItem: ProductItemInput = {
  productId: ID,
  variantId: ID,
  options: [{ itemId: ID }],
  quantity: 1,
};
const productQuote: ProductQuote = {
  productId: ID,
  productName: 'X-Bacon',
  variantId: ID,
  variantName: null,
  options: [{ itemId: ID, name: 'Ovo', groupId: ID, priceCents: 300 }],
  unitPriceCents: 3500,
  totalCents: 3500,
  summary: 'X-Bacon + Ovo',
};
const publicProductCatalog: PublicProductCatalog = {
  categories: [
    {
      id: ID,
      name: 'Lanches',
      products: [
        {
          id: ID,
          name: 'X-Bacon',
          description: '',
          featured: false,
          photoUrl: null,
          soldOut: false,
          variants: [{ id: ID, name: 'Único', priceCents: 3200, soldOut: false }],
          optionGroupIds: [ID],
        },
      ],
    },
  ],
  optionGroups: [
    {
      id: ID,
      name: 'Adicionais',
      minSelect: 0,
      maxSelect: 2,
      items: [{ id: ID, name: 'Ovo', priceCents: 300, soldOut: false }],
    },
  ],
};
const quote: PizzaQuote = {
  pricingRule: 'highest',
  baseCents: 4990,
  optionsCents: 0,
  unitPriceCents: 4990,
  totalCents: 4990,
  summary: 'Calabresa (inteira)',
  fractions: [{ position: 0, flavorId: ID, flavorName: 'Calabresa', label: 'Inteira' }],
  options: [],
};

const stamps = {
  version: 1,
  createdAt: '2026-01-01T12:00:00.000Z',
  updatedAt: '2026-01-01T12:00:00.000Z',
};
const listed = { id: ID, sort: 0, active: true, ...stamps };
const pizzaSize: PizzaSize = {
  ...listed,
  name: 'Média',
  diameterCm: 30,
  slices: 6,
  maxFlavors: 2,
};
const priceTier: PriceTier = { id: ID, name: 'Tradicional', prices: [], sort: 0, ...stamps };
const pizzaFlavor: PizzaFlavor = {
  ...listed,
  name: 'Calabresa',
  description: '',
  category: 'savory',
  tierId: ID,
  color: null,
  featured: false,
  photoUrl: null,
  availability: { soldOut: false, until: null },
};
const optionGroup: OptionGroup = {
  ...listed,
  name: 'Borda',
  minSelect: 1,
  maxSelect: 1,
  allowPerFraction: false,
};
const optionItem: OptionItem = {
  ...listed,
  groupId: ID,
  name: 'Catupiry',
  prices: [],
  availability: { soldOut: false, until: null },
};
const pizzaSettings: PizzaSettings = {
  pricingRule: 'highest',
  fractionOptionPricing: 'full',
  allowMixedCategories: true,
  ...stamps,
};
const staffCatalog: StaffPizzaCatalog = {
  settings: pizzaSettings,
  sizes: [pizzaSize],
  tiers: [priceTier],
  flavors: [pizzaFlavor],
  optionGroups: [{ ...optionGroup, items: [optionItem] }],
};

const availability = { soldOut: false, until: null };
const availabilityResult: AvailabilityResult = {
  target: 'product',
  id: ID,
  soldOut: true,
  until: '2026-12-04T08:00:00.000Z',
};
const catalogSettings: CatalogSettings = {
  soldOutMode: 'next_day',
  version: 1,
  createdAt: '2026-01-01T12:00:00.000Z',
  updatedAt: '2026-01-01T12:00:00.000Z',
};
const productCategory: ProductCategory = {
  id: ID,
  name: 'Lanches',
  sort: 0,
  active: true,
  ...stamps,
};
const productVariant: ProductVariant = {
  id: ID,
  productId: ID,
  name: 'Simples',
  priceCents: 2500,
  sort: 0,
  active: true,
  availability,
  ...stamps,
};
const product: Product = {
  id: ID,
  categoryId: ID,
  name: 'X-Bacon',
  description: '',
  featured: false,
  photoUrl: null,
  sort: 0,
  active: true,
  availability,
  variants: [productVariant],
  optionGroupIds: [ID],
  ...stamps,
};
const productOptionItem: ProductOptionItem = {
  id: ID,
  groupId: ID,
  name: 'Chocolate',
  priceCents: 200,
  sort: 0,
  active: true,
  availability,
  ...stamps,
};
const productOptionGroup: ProductOptionGroup = {
  id: ID,
  name: 'Calda extra',
  minSelect: 0,
  maxSelect: 1,
  sort: 0,
  active: true,
  items: [productOptionItem],
  ...stamps,
};
const staffProductCatalog: StaffProductCatalog = {
  categories: [productCategory],
  products: [product],
  optionGroups: [productOptionGroup],
};

const coupon: StaffCoupon = {
  id: ID,
  code: 'ABC10',
  rule: { kind: 'percent', percent: 10, minOrderCents: 0 },
  startsOn: null,
  endsOn: '2027-02-28',
  maxUses: null,
  maxUsesPerPhone: null,
  firstOrderOnly: false,
  active: true,
  featured: false,
  uses: 0,
  situation: 'active',
  version: 1,
};
const couponList: StaffCouponList = { coupons: [coupon] };
const couponInput = {
  code: 'abc10',
  rule: coupon.rule,
  startsOn: null,
  endsOn: '2027-02-28',
  maxUses: null,
  maxUsesPerPhone: null,
  firstOrderOnly: false,
  active: true,
  featured: false,
};

const appearance: Appearance = {
  theme: DEFAULT_THEME,
  logoUrl: null,
  coverUrl: '/img/t/x/cover/y.webp',
  version: 2,
};
const uploadTicket: ImageUploadTicket = {
  key: 't/x/incoming/y.webp',
  url: '/api/dev/uploads',
  fields: { key: 't/x/incoming/y.webp' },
};

interface Endpoint {
  name: keyof ApiClient;
  call: (api: ApiClient) => Promise<unknown>;
  method: string;
  url: string;
  /** O corpo enviado; ausente no GET. */
  sent?: unknown;
  /** Header extra, além do content-type. */
  header?: Record<string, string>;
  response: () => Response;
  result: unknown;
  error: [status: number, code: string];
}

const credentials = { email: 'dono@forno-alto.test', password: 'foodflow-dev-123' };

const ENDPOINTS: Endpoint[] = [
  {
    name: 'login',
    call: (api) => api.login(credentials),
    method: 'POST',
    url: '/api/auth/login',
    sent: credentials,
    response: () => json(loginResult),
    result: loginResult,
    error: [401, 'invalid_credentials'],
  },
  {
    name: 'selectTenant',
    call: (api) => api.selectTenant({ tenantId: ID }),
    method: 'POST',
    url: '/api/auth/tenant',
    sent: { tenantId: ID },
    response: noContent,
    result: undefined,
    error: [404, 'not_found'],
  },
  {
    name: 'me',
    call: (api) => api.me(),
    method: 'GET',
    url: '/api/auth/me',
    response: () => json(meResult),
    result: meResult,
    error: [401, 'unauthenticated'],
  },
  {
    name: 'checkInvite',
    call: (api) => api.checkInvite({ token: 'a'.repeat(43) }),
    method: 'POST',
    url: '/api/auth/invite/check',
    sent: { token: 'a'.repeat(43) },
    response: () => json({ name: 'Maria', purpose: 'first_access' }),
    result: { name: 'Maria', purpose: 'first_access' },
    error: [410, 'invite_invalid'],
  },
  {
    name: 'acceptInvite',
    call: (api) => api.acceptInvite({ token: 'a'.repeat(43), password: 'senha-nova-123' }),
    method: 'POST',
    url: '/api/auth/invite/accept',
    sent: { token: 'a'.repeat(43), password: 'senha-nova-123' },
    response: noContent,
    result: undefined,
    error: [410, 'invite_invalid'],
  },
  {
    name: 'logout',
    call: (api) => api.logout(),
    method: 'POST',
    url: '/api/auth/logout',
    sent: {},
    response: noContent,
    result: undefined,
    error: [403, 'forbidden'],
  },
  {
    name: 'listUnits',
    call: (api) => api.listUnits(),
    method: 'GET',
    url: '/api/staff/units',
    response: () => json({ items: [unit] }),
    result: [unit],
    error: [403, 'tenant_not_selected'],
  },
  {
    name: 'createUnit',
    call: (api) => api.createUnit({ name: 'Matriz' }),
    method: 'POST',
    url: '/api/staff/units',
    sent: { name: 'Matriz' },
    response: () => json(unit, 201),
    result: unit,
    error: [400, 'validation_failed'],
  },
  {
    name: 'getUnit',
    call: (api) => api.getUnit(ID),
    method: 'GET',
    url: `/api/staff/units/${ID}`,
    response: () => json(unit),
    result: unit,
    error: [404, 'not_found'],
  },
  {
    name: 'updateUnit',
    call: (api) => api.updateUnit(ID, { version: 1, phone: null }),
    method: 'PATCH',
    url: `/api/staff/units/${ID}`,
    sent: { version: 1, phone: null },
    response: () => json(unit),
    result: unit,
    error: [409, 'version_conflict'],
  },
  {
    name: 'openUnit',
    call: (api) => api.openUnit(ID),
    method: 'POST',
    url: `/api/staff/units/${ID}/open`,
    sent: {},
    response: () => json(unit),
    result: unit,
    error: [403, 'forbidden'],
  },
  {
    name: 'closeUnit',
    call: (api) => api.closeUnit(ID),
    method: 'POST',
    url: `/api/staff/units/${ID}/close`,
    sent: {},
    response: () => json(unit),
    result: unit,
    error: [404, 'not_found'],
  },
  {
    name: 'getUnitOperation',
    call: (api) => api.getUnitOperation(ID),
    method: 'GET',
    url: `/api/staff/units/${ID}/operation`,
    response: () => json(operation),
    result: operation,
    error: [404, 'not_found'],
  },
  {
    name: 'putUnitShifts',
    call: (api) => api.putUnitShifts(ID, { shifts: operation.shifts }),
    method: 'PUT',
    url: `/api/staff/units/${ID}/shifts`,
    sent: { shifts: operation.shifts },
    response: () => json(operation.shifts),
    result: operation.shifts,
    error: [422, 'shifts_invalid'],
  },
  {
    name: 'putUnitSettings',
    call: (api) => api.putUnitSettings(ID, putSettings),
    method: 'PUT',
    url: `/api/staff/units/${ID}/settings`,
    sent: putSettings,
    response: () => json(operation.settings),
    result: operation.settings,
    error: [409, 'version_conflict'],
  },
  {
    name: 'createNeighborhood',
    call: (api) => api.createNeighborhood(ID, { name: 'Centro', feeCents: 500 }),
    method: 'POST',
    url: `/api/staff/units/${ID}/neighborhoods`,
    sent: { name: 'Centro', feeCents: 500 },
    response: () => json(neighborhood, 201),
    result: neighborhood,
    error: [422, 'neighborhood_duplicated'],
  },
  {
    name: 'updateNeighborhood',
    call: (api) => api.updateNeighborhood(ID, ID, { version: 1, active: false }),
    method: 'PATCH',
    url: `/api/staff/units/${ID}/neighborhoods/${ID}`,
    sent: { version: 1, active: false },
    response: () => json(neighborhood),
    result: neighborhood,
    error: [409, 'version_conflict'],
  },
  {
    name: 'reorderNeighborhoods',
    call: (api) => api.reorderNeighborhoods(ID, [ID]),
    method: 'PUT',
    url: `/api/staff/units/${ID}/neighborhoods/order`,
    sent: { ids: [ID] },
    response: () => json([neighborhood]),
    result: [neighborhood],
    error: [422, 'order_mismatch'],
  },
  {
    name: 'pixPreview',
    call: (api) => api.pixPreview(ID, 100),
    method: 'POST',
    url: `/api/staff/units/${ID}/pix-preview`,
    sent: { amountCents: 100 },
    response: () => json({ payload: '000201' }),
    result: { payload: '000201' },
    error: [422, 'pix_not_configured'],
  },
  {
    name: 'getStoreByHost',
    call: (api) => api.getStoreByHost('forno-alto.loja.localhost'),
    method: 'GET',
    url: '/api/public/stores/by-host/forno-alto.loja.localhost',
    response: () => json(store),
    result: store,
    error: [404, 'not_found'],
  },
  {
    name: 'getPizzaCatalog',
    call: (api) => api.getPizzaCatalog('forno-alto.loja.localhost'),
    method: 'GET',
    url: '/api/public/stores/by-host/forno-alto.loja.localhost/pizza/catalog',
    response: () => json(catalog),
    result: catalog,
    error: [404, 'not_found'],
  },
  {
    name: 'quotePizza',
    call: (api) => api.quotePizza('forno-alto.loja.localhost', pizzaItem),
    method: 'POST',
    url: '/api/public/stores/by-host/forno-alto.loja.localhost/pizza/quote',
    sent: pizzaItem,
    response: () => json(quote),
    result: quote,
    error: [422, 'flavor_not_found'],
  },
  {
    name: 'getProductCatalog',
    call: (api) => api.getProductCatalog('forno-alto.loja.localhost'),
    method: 'GET',
    url: '/api/public/stores/by-host/forno-alto.loja.localhost/products/catalog',
    response: () => json(publicProductCatalog),
    result: publicProductCatalog,
    error: [404, 'not_found'],
  },
  {
    name: 'quoteProduct',
    call: (api) => api.quoteProduct('forno-alto.loja.localhost', productItem),
    method: 'POST',
    url: '/api/public/stores/by-host/forno-alto.loja.localhost/products/quote',
    sent: productItem,
    response: () => json(productQuote),
    result: productQuote,
    error: [422, 'variant_sold_out'],
  },
  {
    name: 'placeOrder',
    call: (api) => api.placeOrder('forno-alto.loja.localhost', placeOrderInput),
    method: 'POST',
    url: '/api/public/stores/by-host/forno-alto.loja.localhost/orders',
    sent: placeOrderInput,
    response: () => json(placeOrderResult, 201),
    result: placeOrderResult,
    error: [422, 'store_closed'],
  },
  {
    name: 'checkCoupon',
    call: (api) => api.checkCoupon('forno-alto.loja.localhost', checkCouponInput),
    method: 'POST',
    url: '/api/public/stores/by-host/forno-alto.loja.localhost/coupons/check',
    sent: checkCouponInput,
    response: () => json(publicCoupon),
    result: publicCoupon,
    error: [422, 'coupon_not_found'],
  },
  {
    name: 'getPublicOrder',
    call: (api) => api.getPublicOrder('forno-alto.loja.localhost', 'A'.repeat(43)),
    method: 'GET',
    url: '/api/public/stores/by-host/forno-alto.loja.localhost/orders/track',
    header: { 'x-order-token': 'A'.repeat(43) },
    response: () => json(publicOrder),
    result: publicOrder,
    error: [404, 'not_found'],
  },
  {
    name: 'listStaffOrders',
    call: (api) => api.listStaffOrders(ID),
    method: 'GET',
    url: `/api/staff/units/${ID}/orders`,
    response: () => json(staffOrderList),
    result: staffOrderList,
    error: [403, 'forbidden'],
  },
  {
    name: 'getStaffOrder',
    call: (api) => api.getStaffOrder(ID),
    method: 'GET',
    url: `/api/staff/orders/${ID}`,
    response: () => json(staffOrder),
    result: staffOrder,
    error: [404, 'not_found'],
  },
  {
    name: 'setOrderStatus',
    call: (api) => api.setOrderStatus(ID, { version: 1, to: 'accepted' }),
    method: 'POST',
    url: `/api/staff/orders/${ID}/status`,
    sent: { version: 1, to: 'accepted' },
    response: () => json(staffOrder),
    result: staffOrder,
    error: [409, 'version_conflict'],
  },
  {
    name: 'setOrderPayment',
    call: (api) => api.setOrderPayment(ID, { version: 1, paid: true }),
    method: 'POST',
    url: `/api/staff/orders/${ID}/payment`,
    sent: { version: 1, paid: true },
    response: () => json(staffOrder),
    result: staffOrder,
    error: [409, 'version_conflict'],
  },
  {
    name: 'getStaffPizzaCatalog',
    call: (api) => api.getStaffPizzaCatalog(),
    method: 'GET',
    url: '/api/staff/pizza/catalog',
    response: () => json(staffCatalog),
    result: staffCatalog,
    error: [403, 'forbidden'],
  },
  {
    name: 'createPizzaSize',
    call: (api) => api.createPizzaSize({ name: 'Média', slices: 6, maxFlavors: 2 }),
    method: 'POST',
    url: '/api/staff/pizza/sizes',
    sent: { name: 'Média', slices: 6, maxFlavors: 2 },
    response: () => json(pizzaSize, 201),
    result: pizzaSize,
    error: [422, 'catalog_limit_reached'],
  },
  {
    name: 'updatePizzaSize',
    call: (api) => api.updatePizzaSize(ID, { version: 1, active: true }),
    method: 'PATCH',
    url: `/api/staff/pizza/sizes/${ID}`,
    sent: { version: 1, active: true },
    response: () => json(pizzaSize),
    result: pizzaSize,
    error: [422, 'prices_incomplete'],
  },
  {
    name: 'createPriceTier',
    call: (api) => api.createPriceTier({ name: 'Tradicional', prices: [] }),
    method: 'POST',
    url: '/api/staff/pizza/tiers',
    sent: { name: 'Tradicional', prices: [] },
    response: () => json(priceTier, 201),
    result: priceTier,
    error: [422, 'prices_incomplete'],
  },
  {
    name: 'updatePriceTier',
    call: (api) => api.updatePriceTier(ID, { version: 1, name: 'Nova' }),
    method: 'PATCH',
    url: `/api/staff/pizza/tiers/${ID}`,
    sent: { version: 1, name: 'Nova' },
    response: () => json(priceTier),
    result: priceTier,
    error: [409, 'version_conflict'],
  },
  {
    name: 'createPizzaFlavor',
    call: (api) => api.createPizzaFlavor({ name: 'Calabresa', category: 'savory', tierId: ID }),
    method: 'POST',
    url: '/api/staff/pizza/flavors',
    sent: { name: 'Calabresa', category: 'savory', tierId: ID },
    response: () => json(pizzaFlavor, 201),
    result: pizzaFlavor,
    error: [422, 'tier_not_found'],
  },
  {
    name: 'updatePizzaFlavor',
    call: (api) => api.updatePizzaFlavor(ID, { version: 1, color: null }),
    method: 'PATCH',
    url: `/api/staff/pizza/flavors/${ID}`,
    sent: { version: 1, color: null },
    response: () => json(pizzaFlavor),
    result: pizzaFlavor,
    error: [404, 'not_found'],
  },
  {
    name: 'putFlavorPhoto',
    call: (api) => api.putFlavorPhoto(ID, { key: 't/x/incoming/y.webp' }),
    method: 'PUT',
    url: `/api/staff/pizza/flavors/${ID}/photo`,
    sent: { key: 't/x/incoming/y.webp' },
    response: () => json(pizzaFlavor),
    result: pizzaFlavor,
    error: [422, 'image_dimensions_invalid'],
  },
  {
    name: 'deleteFlavorPhoto',
    call: (api) => api.deleteFlavorPhoto(ID),
    method: 'DELETE',
    url: `/api/staff/pizza/flavors/${ID}/photo`,
    sent: {},
    response: () => json(pizzaFlavor),
    result: pizzaFlavor,
    error: [404, 'not_found'],
  },
  {
    name: 'createOptionGroup',
    call: (api) => api.createOptionGroup({ name: 'Borda', minSelect: 1, maxSelect: 1 }),
    method: 'POST',
    url: '/api/staff/pizza/option-groups',
    sent: { name: 'Borda', minSelect: 1, maxSelect: 1 },
    response: () => json(optionGroup, 201),
    result: optionGroup,
    error: [400, 'validation_failed'],
  },
  {
    name: 'updateOptionGroup',
    call: (api) => api.updateOptionGroup(ID, { version: 1, active: false }),
    method: 'PATCH',
    url: `/api/staff/pizza/option-groups/${ID}`,
    sent: { version: 1, active: false },
    response: () => json(optionGroup),
    result: optionGroup,
    error: [409, 'version_conflict'],
  },
  {
    name: 'createOptionItem',
    call: (api) => api.createOptionItem(ID, { name: 'Catupiry', prices: [] }),
    method: 'POST',
    url: `/api/staff/pizza/option-groups/${ID}/items`,
    sent: { name: 'Catupiry', prices: [] },
    response: () => json(optionItem, 201),
    result: optionItem,
    error: [404, 'not_found'],
  },
  {
    name: 'updateOptionItem',
    call: (api) => api.updateOptionItem(ID, { version: 1, active: true }),
    method: 'PATCH',
    url: `/api/staff/pizza/option-items/${ID}`,
    sent: { version: 1, active: true },
    response: () => json(optionItem),
    result: optionItem,
    error: [422, 'prices_incomplete'],
  },
  {
    name: 'getPizzaSettings',
    call: (api) => api.getPizzaSettings(),
    method: 'GET',
    url: '/api/staff/pizza/settings',
    response: () => json(pizzaSettings),
    result: pizzaSettings,
    error: [403, 'forbidden'],
  },
  {
    name: 'putPizzaSettings',
    call: (api) =>
      api.putPizzaSettings({
        version: 0,
        pricingRule: 'average',
        fractionOptionPricing: 'full',
        allowMixedCategories: true,
      }),
    method: 'PUT',
    url: '/api/staff/pizza/settings',
    sent: {
      version: 0,
      pricingRule: 'average',
      fractionOptionPricing: 'full',
      allowMixedCategories: true,
    },
    response: () => json(pizzaSettings),
    result: pizzaSettings,
    error: [409, 'version_conflict'],
  },
  {
    name: 'getStaffProductCatalog',
    call: (api) => api.getStaffProductCatalog(),
    method: 'GET',
    url: `/api/staff/products/catalog`,
    response: () => json(staffProductCatalog),
    result: staffProductCatalog,
    error: [403, 'forbidden'],
  },
  {
    name: 'createProductCategory',
    call: (api) => api.createProductCategory({ name: 'Lanches' }),
    method: 'POST',
    url: `/api/staff/products/categories`,
    sent: { name: 'Lanches' },
    response: () => json(productCategory, 201),
    result: productCategory,
    error: [422, 'catalog_limit_reached'],
  },
  {
    name: 'updateProductCategory',
    call: (api) => api.updateProductCategory(ID, { version: 1, active: false }),
    method: 'PATCH',
    url: `/api/staff/products/categories/${ID}`,
    sent: { version: 1, active: false },
    response: () => json(productCategory),
    result: productCategory,
    error: [409, 'version_conflict'],
  },
  {
    name: 'reorderProductCategories',
    call: (api) => api.reorderProductCategories([ID]),
    method: 'PUT',
    url: `/api/staff/products/categories/order`,
    sent: { ids: [ID] },
    response: () => json([productCategory]),
    result: [productCategory],
    error: [422, 'order_mismatch'],
  },
  {
    name: 'createProduct',
    call: (api) =>
      api.createProduct({
        categoryId: ID,
        name: 'X-Bacon',
        variants: [{ name: 'Simples', priceCents: 2500 }],
      }),
    method: 'POST',
    url: `/api/staff/products/products`,
    sent: { categoryId: ID, name: 'X-Bacon', variants: [{ name: 'Simples', priceCents: 2500 }] },
    response: () => json(product, 201),
    result: product,
    error: [422, 'catalog_limit_reached'],
  },
  {
    name: 'updateProduct',
    call: (api) => api.updateProduct(ID, { version: 1, name: 'X-Salada' }),
    method: 'PATCH',
    url: `/api/staff/products/products/${ID}`,
    sent: { version: 1, name: 'X-Salada' },
    response: () => json(product),
    result: product,
    error: [422, 'product_without_variant'],
  },
  {
    name: 'putProductPhoto',
    call: (api) => api.putProductPhoto(ID, { key: 't/x/incoming/y.webp' }),
    method: 'PUT',
    url: `/api/staff/products/products/${ID}/photo`,
    sent: { key: 't/x/incoming/y.webp' },
    response: () => json(product),
    result: product,
    error: [422, 'image_dimensions_invalid'],
  },
  {
    name: 'deleteProductPhoto',
    call: (api) => api.deleteProductPhoto(ID),
    method: 'DELETE',
    url: `/api/staff/products/products/${ID}/photo`,
    sent: {},
    response: () => json(product),
    result: product,
    error: [404, 'not_found'],
  },
  {
    name: 'reorderProducts',
    call: (api) => api.reorderProducts(ID, [ID]),
    method: 'PUT',
    url: `/api/staff/products/categories/${ID}/products/order`,
    sent: { ids: [ID] },
    response: () => json([product]),
    result: [product],
    error: [422, 'order_mismatch'],
  },
  {
    name: 'createProductVariant',
    call: (api) => api.createProductVariant(ID, { name: 'Simples', priceCents: 2500 }),
    method: 'POST',
    url: `/api/staff/products/products/${ID}/variants`,
    sent: { name: 'Simples', priceCents: 2500 },
    response: () => json(productVariant, 201),
    result: productVariant,
    error: [422, 'catalog_limit_reached'],
  },
  {
    name: 'updateProductVariant',
    call: (api) => api.updateProductVariant(ID, { version: 1, active: false }),
    method: 'PATCH',
    url: `/api/staff/products/variants/${ID}`,
    sent: { version: 1, active: false },
    response: () => json(productVariant),
    result: productVariant,
    error: [422, 'product_without_variant'],
  },
  {
    name: 'reorderProductVariants',
    call: (api) => api.reorderProductVariants(ID, [ID]),
    method: 'PUT',
    url: `/api/staff/products/products/${ID}/variants/order`,
    sent: { ids: [ID] },
    response: () => json([productVariant]),
    result: [productVariant],
    error: [422, 'order_mismatch'],
  },
  {
    name: 'setProductOptionGroups',
    call: (api) => api.setProductOptionGroups(ID, [ID]),
    method: 'PUT',
    url: `/api/staff/products/products/${ID}/option-groups`,
    sent: { groupIds: [ID] },
    response: () => json(product),
    result: product,
    error: [422, 'option_group_not_found'],
  },
  {
    name: 'createProductOptionGroup',
    call: (api) =>
      api.createProductOptionGroup({ name: 'Calda extra', minSelect: 0, maxSelect: 1 }),
    method: 'POST',
    url: `/api/staff/products/option-groups`,
    sent: { name: 'Calda extra', minSelect: 0, maxSelect: 1 },
    response: () => json(productOptionGroup, 201),
    result: productOptionGroup,
    error: [422, 'catalog_limit_reached'],
  },
  {
    name: 'updateProductOptionGroup',
    call: (api) => api.updateProductOptionGroup(ID, { version: 1, minSelect: 0, maxSelect: 2 }),
    method: 'PATCH',
    url: `/api/staff/products/option-groups/${ID}`,
    sent: { version: 1, minSelect: 0, maxSelect: 2 },
    response: () => json(productOptionGroup),
    result: productOptionGroup,
    error: [422, 'option_group_unsatisfiable'],
  },
  {
    name: 'reorderProductOptionGroups',
    call: (api) => api.reorderProductOptionGroups([ID]),
    method: 'PUT',
    url: `/api/staff/products/option-groups/order`,
    sent: { ids: [ID] },
    response: () => json([productOptionGroup]),
    result: [productOptionGroup],
    error: [422, 'order_mismatch'],
  },
  {
    name: 'createProductOptionItem',
    call: (api) => api.createProductOptionItem(ID, { name: 'Chocolate', priceCents: 200 }),
    method: 'POST',
    url: `/api/staff/products/option-groups/${ID}/items`,
    sent: { name: 'Chocolate', priceCents: 200 },
    response: () => json(productOptionItem, 201),
    result: productOptionItem,
    error: [422, 'catalog_limit_reached'],
  },
  {
    name: 'updateProductOptionItem',
    call: (api) => api.updateProductOptionItem(ID, { version: 1, active: false }),
    method: 'PATCH',
    url: `/api/staff/products/option-items/${ID}`,
    sent: { version: 1, active: false },
    response: () => json(productOptionItem),
    result: productOptionItem,
    error: [422, 'option_group_unsatisfiable'],
  },
  {
    name: 'reorderProductOptionItems',
    call: (api) => api.reorderProductOptionItems(ID, [ID]),
    method: 'PUT',
    url: `/api/staff/products/option-groups/${ID}/items/order`,
    sent: { ids: [ID] },
    response: () => json([productOptionItem]),
    result: [productOptionItem],
    error: [422, 'order_mismatch'],
  },
  {
    name: 'setAvailability',
    call: (api) => api.setAvailability({ target: 'product', id: ID, soldOut: true }),
    method: 'PUT',
    url: '/api/staff/catalog/availability',
    sent: { target: 'product', id: ID, soldOut: true },
    response: () => json(availabilityResult),
    result: availabilityResult,
    error: [403, 'forbidden'],
  },
  {
    name: 'getCatalogSettings',
    call: (api) => api.getCatalogSettings(),
    method: 'GET',
    url: '/api/staff/catalog/settings',
    response: () => json(catalogSettings),
    result: catalogSettings,
    error: [403, 'forbidden'],
  },
  {
    name: 'putCatalogSettings',
    call: (api) => api.putCatalogSettings({ version: 1, soldOutMode: 'manual' }),
    method: 'PUT',
    url: '/api/staff/catalog/settings',
    sent: { version: 1, soldOutMode: 'manual' },
    response: () => json(catalogSettings),
    result: catalogSettings,
    error: [409, 'version_conflict'],
  },
  {
    name: 'getAppearance',
    call: (api) => api.getAppearance(),
    method: 'GET',
    url: '/api/staff/appearance',
    response: () => json(appearance),
    result: appearance,
    error: [403, 'forbidden'],
  },
  {
    name: 'putAppearanceTheme',
    call: (api) => api.putAppearanceTheme({ ...DEFAULT_THEME, version: 1 }),
    method: 'PUT',
    url: '/api/staff/appearance/theme',
    sent: { ...DEFAULT_THEME, version: 1 },
    response: () => json(appearance),
    result: appearance,
    error: [409, 'version_conflict'],
  },
  {
    name: 'putAppearanceImage',
    call: (api) => api.putAppearanceImage('cover', { key: 't/x/incoming/y.webp' }),
    method: 'PUT',
    url: '/api/staff/appearance/cover',
    sent: { key: 't/x/incoming/y.webp' },
    response: () => json(appearance),
    result: appearance,
    error: [422, 'image_dimensions_invalid'],
  },
  {
    name: 'deleteAppearanceImage',
    call: (api) => api.deleteAppearanceImage('logo'),
    method: 'DELETE',
    url: '/api/staff/appearance/logo',
    sent: {},
    response: () => json(appearance),
    result: appearance,
    error: [403, 'forbidden'],
  },
  {
    name: 'listCoupons',
    call: (api) => api.listCoupons(),
    method: 'GET',
    url: '/api/staff/coupons',
    response: () => json(couponList),
    result: couponList,
    error: [403, 'forbidden'],
  },
  {
    name: 'createCoupon',
    call: (api) => api.createCoupon(couponInput),
    method: 'POST',
    url: '/api/staff/coupons',
    sent: couponInput,
    response: () => json(coupon),
    result: coupon,
    error: [409, 'coupon_code_taken'],
  },
  {
    name: 'updateCoupon',
    call: (api) => api.updateCoupon(ID, { version: 1, active: false }),
    method: 'PATCH',
    url: `/api/staff/coupons/${ID}`,
    sent: { version: 1, active: false },
    response: () => json(coupon),
    result: coupon,
    error: [409, 'version_conflict'],
  },
  {
    name: 'archiveCoupon',
    call: (api) => api.archiveCoupon(ID, { version: 1 }),
    method: 'POST',
    url: `/api/staff/coupons/${ID}/archive`,
    sent: { version: 1 },
    response: noContent,
    result: undefined,
    error: [404, 'not_found'],
  },
  {
    name: 'requestImageUpload',
    call: (api) => api.requestImageUpload({ contentType: 'image/webp' }),
    method: 'POST',
    url: '/api/staff/images/uploads',
    sent: { contentType: 'image/webp' },
    response: () => json(uploadTicket),
    result: uploadTicket,
    error: [403, 'forbidden'],
  },
];

describe('endpoints', () => {
  it('a tabela cobre todas as funções do cliente', () => {
    const { api } = clientReturning(noContent);

    expect(ENDPOINTS.map((e) => e.name).sort()).toEqual(Object.keys(api).sort());
  });

  it.each<[string, (api: ApiClient, host: string) => Promise<unknown>]>([
    ['getStoreByHost', (api, host) => api.getStoreByHost(host)],
    ['getPizzaCatalog', (api, host) => api.getPizzaCatalog(host)],
    ['quotePizza', (api, host) => api.quotePizza(host, pizzaItem)],
    ['getProductCatalog', (api, host) => api.getProductCatalog(host)],
    ['quoteProduct', (api, host) => api.quoteProduct(host, productItem)],
    ['placeOrder', (api, host) => api.placeOrder(host, placeOrderInput)],
    ['checkCoupon', (api, host) => api.checkCoupon(host, checkCouponInput)],
    ['getPublicOrder', (api, host) => api.getPublicOrder(host, 'A'.repeat(43))],
  ])('%s codifica o host na URL', async (_name, call) => {
    const { api, calls } = clientReturning(() => apiError(404, 'not_found'));

    await expect(call(api, 'a/b?c')).rejects.toThrow();

    expect(calls[0]!.url).toContain('/by-host/a%2Fb%3Fc');
  });

  it('listStaffOrders com updatedSince manda o cursor na query', async () => {
    const { api, calls } = clientReturning(() => json(staffOrderList));

    await expect(api.listStaffOrders(ID, '2026-01-01T12:00:00.000Z')).resolves.toEqual(
      staffOrderList,
    );

    expect(calls[0]!.url).toBe(
      `/api/staff/units/${ID}/orders?updatedSince=2026-01-01T12%3A00%3A00.000Z`,
    );
  });

  describe.each(ENDPOINTS)('$name', (endpoint) => {
    it('sucesso: chama o endpoint e devolve a resposta validada', async () => {
      const { api, calls } = clientReturning(endpoint.response);

      await expect(endpoint.call(api)).resolves.toEqual(endpoint.result);

      expect(calls).toHaveLength(1);
      expect(calls[0]!.url).toBe(endpoint.url);
      // toStrictEqual no objeto inteiro: no GET, não há header nem corpo.
      expect(calls[0]!.init).toStrictEqual({
        method: endpoint.method,
        credentials: 'same-origin',
        ...(endpoint.sent === undefined
          ? endpoint.header
            ? { headers: endpoint.header }
            : {}
          : {
              headers: { 'content-type': 'application/json', ...endpoint.header },
              body: JSON.stringify(endpoint.sent),
            }),
      });
    });

    it('erro da API → ApiError com status, code, details e requestId', async () => {
      const [status, code] = endpoint.error;
      const details = [{ path: 'name', issue: 'too_small' }];
      const { api } = clientReturning(() => apiError(status, code, details));

      await expect(endpoint.call(api)).rejects.toMatchObject({
        name: 'ApiError',
        status,
        code,
        details,
        requestId: 'req-1',
        message: `mensagem de ${code}`,
      });
    });
  });
});
