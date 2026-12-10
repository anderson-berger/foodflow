// Papéis e permissões (spec 000, seção 8): a API autoriza e os fronts escondem botões por aqui.
// `support` fica no fim: é o vínculo da plataforma (decisão 152), com as permissões do dono.
export const ROLES = ['owner', 'manager', 'attendant', 'kitchen', 'courier', 'support'] as const;
export type Role = (typeof ROLES)[number];

/** Papéis que o restaurante pode dar à equipe: só a plataforma cria o `support` (S5). */
export const ASSIGNABLE_ROLES = ROLES.filter((role) => role !== 'support');

export const PERMISSIONS = [
  'units.read',
  'units.create',
  'units.update',
  'units.toggle_open',
  'catalog.read',
  'catalog.manage',
  'catalog.toggle_availability',
  'orders.read',
  'orders.advance',
  'orders.manage',
  'coupons.manage',
] as const;
export type Permission = (typeof PERMISSIONS)[number];

const OWNER_PERMISSIONS = [
  'units.read',
  'units.create',
  'units.update',
  'units.toggle_open',
  'catalog.read',
  'catalog.manage',
  'catalog.toggle_availability',
  'orders.read',
  'orders.advance',
  'orders.manage',
  'coupons.manage',
] as const satisfies readonly Permission[];

export const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  owner: OWNER_PERMISSIONS,
  manager: [
    'units.read',
    'units.update',
    'units.toggle_open',
    'catalog.read',
    'catalog.manage',
    'catalog.toggle_availability',
    'orders.read',
    'orders.advance',
    'orders.manage',
    'coupons.manage',
  ],
  attendant: [
    'units.read',
    'units.toggle_open',
    'catalog.read',
    'catalog.toggle_availability',
    'orders.read',
    'orders.advance',
    'orders.manage',
  ],
  kitchen: [
    'units.read',
    'catalog.read',
    'catalog.toggle_availability',
    'orders.read',
    'orders.advance',
  ],
  courier: [],
  support: OWNER_PERMISSIONS,
};
