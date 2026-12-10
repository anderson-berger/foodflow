import { expect, it } from 'vitest';
import { ASSIGNABLE_ROLES, ROLE_PERMISSIONS, ROLES } from '../src/index.js';

it('P11: o suporte tem as permissões do dono (152)', () => {
  expect(ROLE_PERMISSIONS.support).toEqual(ROLE_PERMISSIONS.owner);
});

it('S5: o papel support vem no fim e fica fora dos papéis atribuíveis', () => {
  expect(ROLES.at(-1)).toBe('support');
  expect(ASSIGNABLE_ROLES).toEqual(['owner', 'manager', 'attendant', 'kitchen', 'courier']);
});
