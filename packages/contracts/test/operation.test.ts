// Contratos do funcionamento da unidade (spec 005, seção 8; tarefa 005/T04).
import { describe, expect, it } from 'vitest';
import {
  CreateNeighborhoodInput,
  ERRORS,
  PutUnitShiftsInput,
  PutUnitSettingsInput,
  UpdateNeighborhoodInput,
} from '../src/index.js';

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

describe('UpdateNeighborhoodInput: area', () => {
  const area = {
    type: 'Polygon',
    coordinates: [
      [
        [-46.6, -23.5],
        [-46.5, -23.5],
        [-46.5, -23.4],
        [-46.6, -23.5],
      ],
    ],
  };
  const version = 1;

  it('aceita só o contorno, ou null para apagar', () => {
    expect(UpdateNeighborhoodInput.safeParse({ version, area }).success).toBe(true);
    expect(UpdateNeighborhoodInput.safeParse({ version, area: null }).success).toBe(true);
  });

  it('não aceita a origem vinda do cliente nem contorno inválido', () => {
    const parsed = UpdateNeighborhoodInput.parse({ version, area, areaSource: 'ibge' });
    expect('areaSource' in parsed).toBe(false);
    expect(
      UpdateNeighborhoodInput.safeParse({ version, area: { ...area, type: 'Point' } }).success,
    ).toBe(false);
  });
});

describe('bairro oficial do IBGE (spec 031)', () => {
  const area = {
    type: 'Polygon',
    coordinates: [
      [
        [-46.6, -23.5],
        [-46.5, -23.5],
        [-46.5, -23.4],
        [-46.6, -23.5],
      ],
    ],
  };

  it('Update aceita só o código; com área e código juntos, recusa', () => {
    const ibgeCode = '4106902001';
    expect(UpdateNeighborhoodInput.safeParse({ version: 1, ibgeCode }).success).toBe(true);
    expect(UpdateNeighborhoodInput.safeParse({ version: 1, ibgeCode, area }).success).toBe(false);
    expect(UpdateNeighborhoodInput.safeParse({ version: 1, ibgeCode: '123' }).success).toBe(false);
  });

  it('Create aceita o código opcional, com 10 dígitos', () => {
    const base = { name: 'Centro', feeCents: 500, cityIbgeCode: '4106902' };
    expect(CreateNeighborhoodInput.safeParse(base).success).toBe(true);
    expect(CreateNeighborhoodInput.safeParse({ ...base, ibgeCode: '4106902001' }).success).toBe(
      true,
    );
    expect(CreateNeighborhoodInput.safeParse({ ...base, ibgeCode: 'abc' }).success).toBe(false);
  });

  it('Create exige a cidade (7 dígitos) e o tipo vale neighborhood por padrão (spec 032)', () => {
    const base = { name: 'Centro', feeCents: 500 };
    expect(CreateNeighborhoodInput.safeParse(base).success).toBe(false);
    expect(CreateNeighborhoodInput.safeParse({ ...base, cityIbgeCode: '123' }).success).toBe(false);
    const ok = CreateNeighborhoodInput.parse({ ...base, cityIbgeCode: '4106902' });
    expect(ok.kind).toBe('neighborhood');
    const city = CreateNeighborhoodInput.safeParse({ ...ok, kind: 'city' });
    expect(city.success).toBe(true);
    expect(CreateNeighborhoodInput.safeParse({ ...ok, kind: 'x' }).success).toBe(false);
  });
});
