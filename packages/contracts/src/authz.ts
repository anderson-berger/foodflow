// Papéis e permissões (spec 000, seção 8): a API autoriza e os fronts escondem botões por aqui.
export const ROLES = ['owner', 'manager', 'attendant', 'kitchen', 'courier'] as const;
export type Role = (typeof ROLES)[number];

export const PERMISSIONS = [
  'units.read',
  'units.create',
  'units.update',
  'units.toggle_open',
] as const;
export type Permission = (typeof PERMISSIONS)[number];

export const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  owner: ['units.read', 'units.create', 'units.update', 'units.toggle_open'],
  manager: ['units.read', 'units.update', 'units.toggle_open'],
  attendant: ['units.read', 'units.toggle_open'],
  kitchen: ['units.read'],
  courier: [],
};
