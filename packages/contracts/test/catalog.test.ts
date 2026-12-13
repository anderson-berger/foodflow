// Contratos do esgotado (spec 004, 9.3; tarefa 004/T06b).
import { describe, expect, it } from 'vitest';
import { AvailabilityResult, ROLE_PERMISSIONS, SetAvailabilityInput } from '../src/index.js';

const ID = '01a227dd-5ac1-7f50-8e7d-ff8cacfb1150';

describe('SetAvailabilityInput', () => {
  it('aceita os três alvos', () => {
    for (const target of ['menu_product', 'menu_variant', 'menu_option']) {
      expect(SetAvailabilityInput.safeParse({ target, id: ID, soldOut: true }).success).toBe(true);
    }
  });

  it('recusa target desconhecido', () => {
    expect(SetAvailabilityInput.safeParse({ target: 'drink', id: ID, soldOut: true }).success).toBe(
      false,
    );
  });
});

describe('AvailabilityResult', () => {
  it('não leva hora de volta', () => {
    expect(
      AvailabilityResult.safeParse({ target: 'menu_product', id: ID, soldOut: true }).success,
    ).toBe(true);
  });
});

describe('catalog.toggle_availability', () => {
  it('é de owner, manager, attendant e kitchen, não do courier', () => {
    const has = (role: keyof typeof ROLE_PERMISSIONS) =>
      ROLE_PERMISSIONS[role].includes('catalog.toggle_availability');
    expect([
      has('owner'),
      has('manager'),
      has('attendant'),
      has('kitchen'),
      has('courier'),
    ]).toEqual([true, true, true, true, false]);
  });
});
