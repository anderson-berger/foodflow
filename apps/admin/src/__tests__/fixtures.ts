import { ApiError, type ApiErrorCode } from '@foodflow/api-client';
import {
  DEFAULT_THEME,
  ROLE_PERMISSIONS,
  type Appearance,
  type MeResult,
  type PizzaSize,
  type Role,
  type StaffCoupon,
  type StaffOrder,
  type StaffPizzaCatalog,
  type StaffProductCatalog,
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
  isOpen: false,
  status: { open: false, paused: false, closesAt: null, opensAt: null },
  pausedUntil: null,
  version: 1,
  createdAt: '2026-01-01T12:00:00.000Z',
  updatedAt: '2026-01-01T12:00:00.000Z',
  ...overrides,
});

const stamps = {
  version: 1,
  createdAt: '2026-01-01T12:00:00.000Z',
  updatedAt: '2026-01-01T12:00:00.000Z',
};

export const pizzaSize = (overrides: Partial<PizzaSize> = {}): PizzaSize => ({
  id: 'size-media',
  name: 'Média',
  diameterCm: 30,
  slices: 6,
  maxFlavors: 2,
  sort: 10,
  active: true,
  ...stamps,
  ...overrides,
});

const prices = (media: number, grande: number) => [
  { sizeId: 'size-media', priceCents: media },
  { sizeId: 'size-grande', priceCents: grande },
];

/** Um catálogo pequeno do admin, com ids legíveis. */
export const staffCatalog = (): StaffPizzaCatalog => {
  const listed = { active: true, ...stamps };
  return {
    settings: {
      pricingRule: 'highest',
      fractionOptionPricing: 'full',
      allowMixedCategories: true,
      version: 0,
      createdAt: null,
      updatedAt: null,
    },
    sizes: [
      pizzaSize(),
      pizzaSize({
        id: 'size-grande',
        name: 'Grande',
        diameterCm: 35,
        slices: 8,
        maxFlavors: 3,
        sort: 20,
      }),
    ],
    tiers: [
      {
        id: 'tier-tradicional',
        name: 'Tradicional',
        prices: prices(4990, 6490),
        sort: 10,
        ...stamps,
      },
      { id: 'tier-especial', name: 'Especial', prices: prices(5790, 7490), sort: 20, ...stamps },
    ],
    flavors: [
      {
        ...listed,
        id: 'flavor-calabresa',
        name: 'Calabresa',
        description: 'Calabresa e cebola',
        category: 'savory',
        tierId: 'tier-tradicional',
        color: '#b45309',
        featured: false,
        photoUrl: null,
        availability: { soldOut: false, until: null },
        sort: 10,
      },
      {
        ...listed,
        id: 'flavor-chocolate',
        name: 'Chocolate',
        description: '',
        category: 'sweet',
        tierId: 'tier-especial',
        color: null,
        featured: false,
        photoUrl: null,
        availability: { soldOut: false, until: null },
        sort: 20,
      },
    ],
    optionGroups: [
      {
        ...listed,
        id: 'group-borda',
        name: 'Borda',
        minSelect: 1,
        maxSelect: 1,
        allowPerFraction: false,
        sort: 10,
        items: [
          {
            ...listed,
            id: 'item-sem-borda',
            groupId: 'group-borda',
            name: 'Sem borda',
            prices: prices(0, 0),
            availability: { soldOut: false, until: null },
            sort: 10,
          },
          {
            ...listed,
            id: 'item-catupiry',
            groupId: 'group-borda',
            name: 'Catupiry',
            prices: prices(800, 1000),
            availability: { soldOut: false, until: null },
            sort: 20,
          },
        ],
      },
    ],
  };
};

/** O cardápio de demonstração (spec 001, 7.1), como o admin o recebe. O id é o nome. */
export function demoStaffCatalog(): StaffPizzaCatalog {
  const listed = (name: string, sort: number) => ({
    id: name,
    name,
    sort,
    active: true,
    ...stamps,
  });
  const sizes = (
    [
      ['Pequena', 25, 4, 1],
      ['Média', 30, 6, 2],
      ['Grande', 35, 8, 3],
      ['Gigante', 40, 12, 4],
    ] as const
  ).map(([name, diameterCm, slices, maxFlavors], sort) => ({
    ...listed(name, sort),
    diameterCm,
    slices,
    maxFlavors,
  }));
  const bySize = (...cents: number[]) =>
    cents.map((priceCents, index) => ({ sizeId: sizes[index]!.id, priceCents }));

  const tiers = [
    { name: 'Tradicional', prices: bySize(3490, 4990, 6490, 7990) },
    { name: 'Especial', prices: bySize(3990, 5790, 7490, 8990) },
    { name: 'Doce', prices: bySize(3290, 4590, 5990, 7290) },
  ].map(({ name, prices }, sort) => ({ id: name, name, prices, sort, ...stamps }));

  const flavors = (
    [
      ['Calabresa', 'savory', 'Tradicional'],
      ['Margherita', 'savory', 'Tradicional'],
      ['Portuguesa', 'savory', 'Tradicional'],
      ['Frango com catupiry', 'savory', 'Tradicional'],
      ['Quatro queijos', 'savory', 'Especial'],
      ['Parma e rúcula', 'savory', 'Especial'],
      ['Chocolate com morango', 'sweet', 'Doce'],
      ['Romeu e Julieta', 'sweet', 'Doce'],
    ] as const
  ).map(([name, category, tierId], sort) => ({
    ...listed(name, sort),
    description: '',
    category,
    tierId,
    color: null,
    featured: false,
    photoUrl: null,
    availability: { soldOut: false, until: null },
  }));

  const group = (
    name: string,
    sort: number,
    rules: { minSelect: number; maxSelect: number; allowPerFraction: boolean },
    items: [string, number[]][],
  ) => ({
    ...listed(name, sort),
    ...rules,
    items: items.map(([itemName, cents], itemSort) => ({
      ...listed(itemName, itemSort),
      groupId: name,
      prices: bySize(...cents),
      availability: { soldOut: false, until: null },
    })),
  });

  return {
    settings: {
      pricingRule: 'highest',
      fractionOptionPricing: 'full',
      allowMixedCategories: true,
      version: 0,
      createdAt: null,
      updatedAt: null,
    },
    sizes,
    tiers,
    flavors,
    optionGroups: [
      group('Borda', 0, { minSelect: 1, maxSelect: 1, allowPerFraction: false }, [
        ['Sem borda recheada', [0, 0, 0, 0]],
        ['Catupiry', [600, 800, 1000, 1200]],
        ['Cheddar', [600, 800, 1000, 1200]],
      ]),
      group('Adicionais', 1, { minSelect: 0, maxSelect: 3, allowPerFraction: true }, [
        ['Bacon', [500, 600, 800, 1000]],
        ['Azeitona preta', [300, 400, 500, 600]],
      ]),
    ],
  };
}

/** O seed de demonstração de produtos (spec 004, 12), como o admin o recebe. O id é o nome. */
export function staffProductCatalog(): StaffProductCatalog {
  const availability = { soldOut: false, until: null };
  const row = (id: string, name: string, sort: number) => ({
    id,
    name,
    sort,
    active: true,
    ...stamps,
  });
  const variants = (productId: string, list: [string, number][]) =>
    list.map(([name, priceCents], sort) => ({
      ...row(`${productId}/${name}`, name, sort),
      productId,
      priceCents,
      availability,
    }));
  const product = (
    id: string,
    categoryId: string,
    sort: number,
    list: [string, number][],
    extra: { featured?: boolean; optionGroupIds?: string[] } = {},
  ) => ({
    ...row(id, id, sort),
    categoryId,
    description: '',
    featured: extra.featured ?? false,
    photoUrl: null,
    availability,
    variants: variants(id, list),
    optionGroupIds: extra.optionGroupIds ?? [],
  });
  const items = (groupId: string, list: [string, number][]) =>
    list.map(([name, priceCents], sort) => ({
      ...row(`${groupId}/${name}`, name, sort),
      groupId,
      priceCents,
      availability,
    }));

  return {
    categories: [row('Refrigerantes', 'Refrigerantes', 0), row('Sobremesas', 'Sobremesas', 1)],
    products: [
      product(
        'Coca-Cola',
        'Refrigerantes',
        0,
        [
          ['Lata 350 ml', 600],
          ['2 L', 1400],
        ],
        { featured: true },
      ),
      product('Guaraná', 'Refrigerantes', 1, [
        ['Lata 350 ml', 550],
        ['2 L', 1200],
      ]),
      product('Pudim', 'Sobremesas', 0, [['Fatia', 1200]], { optionGroupIds: ['Calda extra'] }),
    ],
    optionGroups: [
      {
        ...row('Calda extra', 'Calda extra', 0),
        minSelect: 0,
        maxSelect: 1,
        items: items('Calda extra', [
          ['Chocolate', 200],
          ['Caramelo', 200],
        ]),
      },
    ],
  };
}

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
