// O roteiro do Início (spec 009, fase C): quando cada passo está pronto.
import type { UnitOperation, UnitSettings } from '@foodflow/contracts';
import { describe, expect, it } from 'vitest';
import {
  currentStep,
  doneCount,
  setupComplete,
  setupSteps,
  type Fetched,
  type SetupInput,
} from '../modules/home/setup-steps';
import { appearance, unit } from './fixtures';
import { product, staffMenu } from './menu-fixtures';

const ok = <T>(data: T): Fetched<T> => ({ status: 'ok', data });
const failed = { status: 'error' } as const;

const SETTINGS: UnitSettings = {
  deliveryMode: 'off',
  deliveryFeeCents: null,
  pickupEnabled: false,
  minOrderCents: 0,
  deliveryMinutes: null,
  pickupMinutes: null,
  payments: { cash: false, pix: false, credit: false, debit: false, mealVoucher: false },
  pix: null,
  autoCancelMinutes: null,
  version: 0,
  createdAt: null,
  updatedAt: null,
};

const operation = (over: Partial<UnitOperation> = {}, settings: Partial<UnitSettings> = {}) =>
  ({
    status: {
      open: false,
      paused: false,
      closesAt: null,
      opensAt: null,
      timeZone: 'America/Sao_Paulo',
    },
    shifts: [],
    settings: { ...SETTINGS, ...settings },
    neighborhoods: [],
    ...over,
  }) satisfies UnitOperation;

const withProducts = (...active: boolean[]) =>
  staffMenu({ products: active.map((isActive, n) => product(100 + n, { active: isActive })) });

const empty = (): SetupInput => ({
  unit: ok(unit({ id: 'u' })),
  operation: ok(operation()),
  menu: ok(withProducts()),
  appearance: ok(appearance()),
});

const full = (): SetupInput => ({
  unit: ok(unit({ id: 'u', phone: '11999990000', addressLine: 'Rua A, 1' })),
  operation: ok(
    operation(
      { shifts: [{ weekday: 1, opensAt: 600, closesAt: 900 }] },
      {
        deliveryMode: 'fixed',
        deliveryFeeCents: 500,
        payments: { ...SETTINGS.payments, cash: true },
      },
    ),
  ),
  menu: ok(withProducts(true)),
  appearance: ok(appearance({ logoUrl: '/l.png', coverUrl: '/c.png' })),
});

const stateOf = (input: SetupInput, id: string) =>
  setupSteps(input).find((step) => step.id === id)?.state;

describe('roteiro do Início', () => {
  it('tem seis passos, na ordem', () => {
    expect(setupSteps(empty()).map((step) => step.id)).toEqual([
      'dados',
      'horarios',
      'entrega',
      'pagamento',
      'cardapio',
      'aparencia',
    ]);
  });

  it('loja sem configuração: tudo pendente, o primeiro em destaque', () => {
    const steps = setupSteps(empty());

    expect(steps.every((step) => step.state === 'pending')).toBe(true);
    expect(doneCount(steps)).toBe(0);
    expect(currentStep(steps)?.id).toBe('dados');
    expect(setupComplete(steps)).toBe(false);
  });

  it('loja configurada: seis de seis e sem passo atual', () => {
    const steps = setupSteps(full());

    expect(doneCount(steps)).toBe(6);
    expect(currentStep(steps)).toBeNull();
    expect(setupComplete(steps)).toBe(true);
  });

  it('o destaque vai para o primeiro pendente, não para o primeiro da lista', () => {
    const input = { ...full(), appearance: ok(appearance()) };

    expect(currentStep(setupSteps(input))?.id).toBe('aparencia');
  });

  it('dados: precisa de telefone e de endereço', () => {
    const base = full();
    const onlyPhone = { ...base, unit: ok(unit({ phone: '11999990000' })) };

    expect(stateOf(onlyPhone, 'dados')).toBe('pending');
    expect(stateOf(base, 'dados')).toBe('done');
  });

  it('sem unidade: dados, horários, entrega e pagamento pendentes', () => {
    const input = { ...full(), unit: ok(null), operation: null };

    for (const id of ['dados', 'horarios', 'entrega', 'pagamento']) {
      expect(stateOf(input, id)).toBe('pending');
    }
  });

  it('entrega: só retirada ligada também vale', () => {
    const input = { ...full(), operation: ok(operation({}, { pickupEnabled: true })) };

    expect(stateOf(input, 'entrega')).toBe('done');
    expect(stateOf(empty(), 'entrega')).toBe('pending');
  });

  it('pagamento: Pix ligado exige o Pix preenchido', () => {
    const pix = {
      keyType: 'email',
      key: 'a@b.co',
      merchantName: 'Forno',
      merchantCity: 'Sao Paulo',
    } as const;
    const payments = { ...SETTINGS.payments, pix: true };
    const withoutKey = { ...full(), operation: ok(operation({}, { payments })) };
    const withKey = { ...full(), operation: ok(operation({}, { payments, pix })) };

    expect(stateOf(withoutKey, 'pagamento')).toBe('pending');
    expect(stateOf(withKey, 'pagamento')).toBe('done');
  });

  it('cardápio: um produto ativo basta; só inativos ou nenhum, pendente', () => {
    const none = { ...empty(), menu: ok(withProducts()) };
    const onlyInactive = { ...empty(), menu: ok(withProducts(false, false)) };
    const withActive = { ...empty(), menu: ok(withProducts(false, true)) };

    expect(stateOf(none, 'cardapio')).toBe('pending');
    expect(stateOf(onlyInactive, 'cardapio')).toBe('pending');
    expect(stateOf(withActive, 'cardapio')).toBe('done');
  });

  it('cardápio: o passo leva a Produtos e lê só o cardápio novo', () => {
    const step = setupSteps(empty()).find((entry) => entry.id === 'cardapio');

    expect(step?.to).toBe('/cardapio/produtos');
    expect(step?.sources).toEqual(['menu']);
  });

  it('chamada que falha: só o passo dela fica sem verificar', () => {
    const input = { ...full(), appearance: failed };
    const steps = setupSteps(input);

    expect(steps.find((step) => step.id === 'aparencia')?.state).toBe('unknown');
    expect(doneCount(steps)).toBe(5);
    expect(currentStep(steps)).toBeNull();
    // Falha ao verificar não é pendência: a loja segue na operação.
    expect(setupComplete(steps)).toBe(true);
  });

  it('tudo sem verificar não conta como completo', () => {
    const input = {
      ...full(),
      unit: failed,
      operation: failed,
      menu: failed,
      appearance: failed,
    };

    expect(setupComplete(setupSteps(input))).toBe(false);
  });

  it('operação com falha: horários, entrega e pagamento sem verificar', () => {
    const input = { ...full(), operation: failed };

    for (const id of ['horarios', 'entrega', 'pagamento']) {
      expect(stateOf(input, id)).toBe('unknown');
    }
    expect(stateOf(input, 'dados')).toBe('done');
  });

  it('cardápio: a leitura que falha deixa o passo sem verificar', () => {
    expect(stateOf({ ...full(), menu: failed }, 'cardapio')).toBe('unknown');
  });

  it('a lista de unidades com falha deixa os passos da unidade sem verificar', () => {
    const input = { ...full(), unit: failed };

    expect(stateOf(input, 'dados')).toBe('unknown');
    expect(stateOf(input, 'cardapio')).toBe('done');
  });
});
