// Contratos do funcionamento da unidade (spec 005, seção 8; tarefa 005/T04).
import { describe, expect, it } from 'vitest';
import { ERRORS, PutUnitShiftsInput, PutUnitSettingsInput } from '../src/index.js';

const shift = { weekday: 1, opensAt: 1080, closesAt: 1380 };

const settings = {
  version: 0,
  deliveryMode: 'fixed',
  deliveryFeeCents: 500,
  pickupEnabled: false,
  minOrderCents: 0,
  deliveryMinutes: { min: 40, max: 60 },
  pickupMinutes: null,
  payments: { cash: true, pix: false, credit: false, debit: false, mealVoucher: false },
  pix: null,
  autoCancelMinutes: null,
};

describe('PutUnitShiftsInput', () => {
  it('aceita 21 turnos e recusa 22', () => {
    expect(PutUnitShiftsInput.safeParse({ shifts: Array(21).fill(shift) }).success).toBe(true);
    expect(PutUnitShiftsInput.safeParse({ shifts: Array(22).fill(shift) }).success).toBe(false);
  });
});

describe('PutUnitSettingsInput', () => {
  it('aceita uma configuração válida', () => {
    expect(PutUnitSettingsInput.safeParse(settings).success).toBe(true);
  });

  it('recusa o mínimo de minutos maior que o máximo', () => {
    const bad = { ...settings, deliveryMinutes: { min: 70, max: 40 } };
    expect(PutUnitSettingsInput.safeParse(bad).success).toBe(false);
  });

  it('recusa o modo fixo sem taxa e a taxa fora do modo fixo', () => {
    expect(PutUnitSettingsInput.safeParse({ ...settings, deliveryFeeCents: null }).success).toBe(
      false,
    );
    const off = { ...settings, deliveryMode: 'off', deliveryMinutes: null };
    expect(PutUnitSettingsInput.safeParse(off).success).toBe(false);
  });
});

describe('erros novos', () => {
  it('os 7 códigos da 9.4 são 422', () => {
    for (const code of [
      'shifts_invalid',
      'unit_not_in_shift',
      'no_fulfillment_mode',
      'no_payment_method',
      'pix_key_invalid',
      'pix_not_configured',
      'neighborhood_duplicated',
    ] as const) {
      expect(ERRORS[code].status).toBe(422);
    }
  });
});
