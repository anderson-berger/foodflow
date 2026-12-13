// Funcionamento da unidade no admin (spec 005, seção 13.4): turnos, configurações, estado e pausa.
import type { OpeningStatus, UnitOperation } from '@foodflow/contracts';
import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  copyDays,
  crossesMidnight,
  isAllDay,
  toShifts,
  toWeekForm,
} from '../modules/units/shifts-form';
import {
  NO_SETTINGS,
  settingsFormError,
  toPutSettings,
  toSettingsForm,
} from '../modules/units/settings-form';
import { unitStatusShort, unitStatusText } from '../modules/units/unit-status';
import { useUnitOperation } from '../modules/units/useUnitOperation';
import { CONFLICT_MESSAGE, useUnits } from '../modules/units/useUnits';
import { useSessionStore } from '../stores/session';
import { api } from './api-mock';
import { apiError, meAs, unit } from './fixtures';

vi.mock('../boot/api', () => import('./api-mock'));

beforeEach(() => {
  vi.resetAllMocks();
  setActivePinia(createPinia());
});

const row = (opens: string, closes: string) => ({ opens, closes });
const emptyWeek = () => toWeekForm([]);

describe('shifts-form', () => {
  it('M1: copiar o domingo de 2 turnos deixa os 7 dias iguais', () => {
    const week = emptyWeek();
    week[0] = [row('11:00', '14:00'), row('18:00', '23:00')];

    const copied = copyDays(week, 0, [0, 1, 2, 3, 4, 5, 6]);

    expect(copied).toHaveLength(7);
    for (const day of copied) expect(day).toEqual(week[0]);
    // Cópias, e não a mesma lista: editar um dia não muda os outros.
    expect(copied[1]).not.toBe(copied[0]);
    expect(copied[1]![0]).not.toBe(copied[0]![0]);
  });

  it('M2: 18:00–02:00 é válido e vira o dia', () => {
    const week = emptyWeek();
    week[5] = [row('18:00', '02:00')];

    expect(toShifts(week)).toEqual([{ weekday: 5, opensAt: 1080, closesAt: 120 }]);
    expect(crossesMidnight(row('18:00', '02:00'))).toBe(true);
    expect(crossesMidnight(row('18:00', '23:00'))).toBe(false);
    expect(isAllDay(row('00:00', '00:00'))).toBe(true);
    expect(isAllDay(row('18:00', '02:00'))).toBe(false);
  });

  it('M4: hora inválida, mais de 3 turnos e sobreposição, com as três mensagens', () => {
    const bad = emptyWeek();
    bad[2] = [row('25:00', '23:00')];
    expect(toShifts(bad)).toBe('Hora inválida em terça');
    bad[2] = [row('', '23:00')];
    expect(toShifts(bad)).toBe('Hora inválida em terça');

    const many = emptyWeek();
    many[1] = [row('08:00', '09:00'), row('10:00', '11:00'), row('12:00', '13:00')];
    many[1].push(row('14:00', '15:00'));
    expect(toShifts(many)).toBe('No máximo 3 turnos por dia');

    const overlap = emptyWeek();
    overlap[1] = [row('18:00', '23:00'), row('22:00', '23:30')];
    expect(toShifts(overlap)).toBe('Turnos sobrepostos');
    // A parte que passa da meia-noite conta no dia seguinte.
    const next = emptyWeek();
    next[0] = [row('22:00', '02:00')];
    next[1] = [row('01:00', '03:00')];
    expect(toShifts(next)).toBe('Turnos sobrepostos');
  });

  it('ida e volta: a semana da API vira formulário e depois turnos', () => {
    const shifts = [
      { weekday: 0, opensAt: 0, closesAt: 0 },
      { weekday: 2, opensAt: 1080, closesAt: 1410 },
      { weekday: 2, opensAt: 660, closesAt: 840 },
    ];

    const week = toWeekForm(shifts);

    expect(week[2]).toEqual([row('11:00', '14:00'), row('18:00', '23:30')]);
    expect(toShifts(week)).toEqual([
      { weekday: 0, opensAt: 0, closesAt: 0 },
      { weekday: 2, opensAt: 660, closesAt: 840 },
      { weekday: 2, opensAt: 1080, closesAt: 1410 },
    ]);
  });
});

describe('settings-form', () => {
  const filled = () => ({
    ...toSettingsForm(NO_SETTINGS),
    pickupEnabled: true,
    pickupMin: '15',
    pickupMax: '25',
    payments: { ...NO_SETTINGS.payments, cash: true },
  });

  it('N7: autoCancelMinutes vai e volta igual', () => {
    for (const autoCancelMinutes of [30, null]) {
      const form = toSettingsForm({ ...NO_SETTINGS, autoCancelMinutes });

      expect(form.autoCancelMinutes).toBe(autoCancelMinutes);
      expect(toPutSettings(form, 1).autoCancelMinutes).toBe(autoCancelMinutes);
    }
  });

  it('M3: modo por bairro sem bairro ativo', () => {
    const form = { ...filled(), deliveryMode: 'neighborhoods' as const };

    expect(settingsFormError(form, 0)).toBe('Cadastre um bairro antes');
    expect(settingsFormError({ ...form, deliveryMin: '30', deliveryMax: '50' }, 1)).toBeNull();
  });

  it('as outras mensagens, na ordem da tabela', () => {
    expect(settingsFormError(filled(), 0)).toBeNull();
    expect(settingsFormError({ ...filled(), pickupEnabled: false }, 0)).toBe(
      'Ligue a entrega ou a retirada',
    );
    expect(settingsFormError({ ...filled(), pickupMin: '30', pickupMax: '20' }, 0)).toBe(
      'Tempo de retirada inválido',
    );
    expect(settingsFormError({ ...filled(), pickupMin: '' }, 0)).toBe('Tempo de retirada inválido');
    const fixed = { ...filled(), deliveryMode: 'fixed' as const, deliveryFee: '5,00' };
    expect(settingsFormError(fixed, 0)).toBe('Tempo de entrega inválido');
    expect(settingsFormError({ ...fixed, deliveryMin: '30', deliveryMax: '50' }, 0)).toBeNull();
    expect(
      settingsFormError({ ...fixed, deliveryMin: '30', deliveryMax: '50', deliveryFee: '' }, 0),
    ).toBe('Taxa de entrega inválida');
    expect(settingsFormError({ ...filled(), payments: { ...NO_SETTINGS.payments } }, 0)).toBe(
      'Ligue pelo menos uma forma de pagamento',
    );
    const pix = { ...filled(), payments: { ...NO_SETTINGS.payments, pix: true } };
    expect(settingsFormError(pix, 0)).toBe('Preencha a chave Pix');
    const complete = {
      ...pix,
      pix: { keyType: 'cpf' as const, key: '123', merchantName: 'Forno', merchantCity: 'Recife' },
    };
    expect(settingsFormError(complete, 0)).toBeNull();
    expect(settingsFormError({ ...complete, pix: { ...complete.pix, merchantCity: ' ' } }, 0)).toBe(
      'Preencha a chave Pix',
    );
  });

  it('M5: a taxa "5,00" vira 500 no modo fixo e null nos outros', () => {
    const base = { ...filled(), deliveryMin: '30', deliveryMax: '50', deliveryFee: '5,00' };

    expect(toPutSettings({ ...base, deliveryMode: 'fixed' }, 3).deliveryFeeCents).toBe(500);
    expect(
      toPutSettings({ ...base, deliveryMode: 'neighborhoods' }, 3).deliveryFeeCents,
    ).toBeNull();
    expect(toPutSettings({ ...base, deliveryMode: 'off' }, 3).deliveryFeeCents).toBeNull();
  });

  it('toPutSettings: tempos e Pix só do que está ligado, e dinheiro em centavos', () => {
    const form = {
      ...filled(),
      deliveryMode: 'fixed' as const,
      deliveryFee: '5,00',
      minOrder: '20,00',
      deliveryMin: '40',
      deliveryMax: '60',
      pix: {
        keyType: 'email' as const,
        key: ' a@b.c ',
        merchantName: 'Forno',
        merchantCity: 'Rio',
      },
    };

    expect(toPutSettings(form, 2)).toMatchObject({
      version: 2,
      minOrderCents: 2000,
      deliveryMinutes: { min: 40, max: 60 },
      pickupMinutes: { min: 15, max: 25 },
      pix: null,
    });
    expect(toPutSettings({ ...form, payments: { ...form.payments, pix: true } }, 2).pix).toEqual({
      keyType: 'email',
      key: 'a@b.c',
      merchantName: 'Forno',
      merchantCity: 'Rio',
    });
    expect(toPutSettings({ ...form, deliveryMode: 'off', pickupEnabled: false }, 2)).toMatchObject({
      deliveryMinutes: null,
      pickupMinutes: null,
    });
  });
});

describe('unitStatusText', () => {
  // Relógio de parede de São Paulo (UTC-3), em qualquer fuso da máquina.
  const at = (day: number, hour: number, minute = 0) =>
    new Date(Date.UTC(2026, 11, day, hour + 3, minute)).toISOString();
  const now = new Date(Date.UTC(2026, 11, 3, 18, 0)); // quinta, 15:00
  const status = (overrides: Partial<OpeningStatus>): OpeningStatus => ({
    open: false,
    paused: false,
    closesAt: null,
    opensAt: null,
    timeZone: 'America/Sao_Paulo',
    ...overrides,
  });

  it('usa o fuso da loja, e não o do navegador (Manaus, relógio em UTC)', () => {
    // 03:30 UTC é 23:30 de quinta em Manaus (UTC-4) e 00:30 de sexta em São Paulo.
    const manausNow = new Date('2026-12-04T03:30:00Z');
    const manaus = status({ opensAt: '2026-12-04T22:30:00Z', timeZone: 'America/Manaus' });
    expect(unitStatusText(manaus, manausNow)).toBe('Fechada · abre amanhã às 18:30');
    expect(unitStatusText({ ...manaus, timeZone: 'America/Sao_Paulo' }, manausNow)).toBe(
      'Fechada · abre hoje às 19:30',
    );
    expect(
      unitStatusText(
        status({ open: true, closesAt: '2026-12-04T03:30:00Z', timeZone: 'America/Manaus' }),
        manausNow,
      ),
    ).toBe('Aberta até 23:30');
  });

  it('M6: os seis textos', () => {
    expect(unitStatusText(status({ open: true, closesAt: at(3, 23, 30) }), now)).toBe(
      'Aberta até 23:30',
    );
    expect(unitStatusText(status({ paused: true, opensAt: at(3, 21, 10) }), now)).toBe(
      'Pausada até 21:10',
    );
    expect(unitStatusText(status({ opensAt: at(3, 18) }), now)).toBe(
      'Fechada · abre hoje às 18:00',
    );
    expect(unitStatusText(status({ opensAt: at(4, 18) }), now)).toBe(
      'Fechada · abre amanhã às 18:00',
    );
    expect(unitStatusText(status({ opensAt: at(11, 18) }), now)).toBe(
      'Fechada · abre sexta às 18:00',
    );
    expect(unitStatusText(status({}), now)).toBe('Fechada · sem horário');
  });
});

describe('useUnitOperation', () => {
  const operation = (version = 1): UnitOperation => ({
    status: {
      open: false,
      paused: false,
      closesAt: null,
      opensAt: null,
      timeZone: 'America/Sao_Paulo',
    },
    shifts: [],
    settings: { ...NO_SETTINGS, deliveryMode: 'off', pickupEnabled: true, version },
    neighborhoods: [],
  });

  async function loaded() {
    useSessionStore().me = meAs('owner');
    api.getUnitOperation.mockResolvedValue(operation());
    const state = useUnitOperation('unit-1');
    await state.load();
    return state;
  }

  it('M7: 409 recarrega e mostra a CONFLICT_MESSAGE', async () => {
    const state = await loaded();
    api.getUnitOperation.mockClear();
    api.getUnitOperation.mockResolvedValue(operation(2));

    const done = await state.save(() => Promise.reject(apiError(409, 'version_conflict')));

    expect(done).toBe(false);
    expect(api.getUnitOperation).toHaveBeenCalledTimes(1);
    expect(state.notice.value).toBe(CONFLICT_MESSAGE);
    expect(state.error.value).toBeNull();
    expect(state.operation.value?.settings.version).toBe(2);
  });

  it('gravar recarrega, avisa e o formulário não é apagado por outra aba', async () => {
    const state = await loaded();
    state.form.minOrder = '9,99';
    api.putUnitShifts.mockResolvedValue([]);

    await expect(
      state.save(async () => void (await api.putUnitShifts('unit-1', { shifts: [] })), 'Salvo.'),
    ).resolves.toBe(true);

    expect(state.success.value).toBe('Salvo.');
    expect(state.form.minOrder).toBe('9,99');
  });

  it('saveSettings valida antes de ir à API e envia o version gravado', async () => {
    const state = await loaded();
    state.form.pickupMin = '';

    await expect(state.saveSettings()).resolves.toBe(false);
    expect(state.error.value).toBe('Tempo de retirada inválido.');
    expect(api.putUnitSettings).not.toHaveBeenCalled();

    Object.assign(state.form, { pickupMin: '15', pickupMax: '25' });
    state.form.payments.cash = true;
    api.putUnitSettings.mockResolvedValue(operation().settings);
    await expect(state.saveSettings()).resolves.toBe(true);
    expect(api.putUnitSettings).toHaveBeenCalledWith(
      'unit-1',
      expect.objectContaining({ version: 1, pickupEnabled: true }),
    );
  });

  it('prévia do Pix: guarda o payload; no erro, mostra a mensagem', async () => {
    const state = await loaded();
    api.pixPreview.mockResolvedValueOnce({ payload: '000201ABCD' });

    await state.previewPix();
    expect(state.preview.value).toBe('000201ABCD');
    expect(api.pixPreview).toHaveBeenCalledWith('unit-1', 100);

    api.pixPreview.mockRejectedValueOnce(apiError(422, 'pix_not_configured'));
    await state.previewPix();
    expect(state.preview.value).toBe('');
    expect(state.error.value).toBe('erro pix_not_configured.');
  });
});

describe('Pausar e Retomar na lista', () => {
  const now = new Date(Date.UTC(2026, 11, 3, 18, 0)); // 15:00 em São Paulo
  const iso = (hour: number, minute: number) =>
    new Date(Date.UTC(2026, 11, 3, hour + 3, minute)).toISOString();
  const open = unit({
    isOpen: true,
    status: {
      open: true,
      paused: false,
      closesAt: iso(23, 30),
      opensAt: null,
      timeZone: 'America/Sao_Paulo',
    },
  });
  const paused = unit({
    status: {
      open: false,
      paused: true,
      closesAt: null,
      opensAt: iso(21, 10),
      timeZone: 'America/Sao_Paulo',
    },
  });

  it('M8: o texto e o botão trocam pelo que a API devolveu', async () => {
    api.listUnits.mockResolvedValue([open]);
    const { units, pause, resume, load } = useUnits();
    await load();
    const button = () => (units.value[0]!.status.open ? 'Pausar' : 'Retomar');
    const text = () => unitStatusText(units.value[0]!.status, now);
    expect([text(), button()]).toEqual(['Aberta até 23:30', 'Pausar']);

    api.closeUnit.mockResolvedValue(paused);
    await pause(units.value[0]!);
    expect([text(), button()]).toEqual(['Pausada até 21:10', 'Retomar']);
    expect(api.closeUnit).toHaveBeenCalledWith('unit-1');

    api.openUnit.mockResolvedValue(open);
    await resume(units.value[0]!);
    expect([text(), button()]).toEqual(['Aberta até 23:30', 'Pausar']);
    expect(api.openUnit).toHaveBeenCalledWith('unit-1');
  });

  it('unit_not_in_shift mostra a mensagem do erro e mantém o estado', async () => {
    api.listUnits.mockResolvedValue([open]);
    const { units, error, pause, load } = useUnits();
    await load();
    api.closeUnit.mockRejectedValue(apiError(422, 'unit_not_in_shift'));

    await pause(units.value[0]!);

    expect(error.value).toBe('erro unit_not_in_shift.');
    expect(units.value[0]).toEqual(open);
  });
});

describe('unitStatusShort', () => {
  const status = (overrides: Partial<OpeningStatus>): OpeningStatus => ({
    open: false,
    paused: false,
    closesAt: null,
    opensAt: null,
    timeZone: 'America/Sao_Paulo',
    ...overrides,
  });

  it('uma palavra para aberta, pausada e fechada', () => {
    expect(unitStatusShort(status({ open: true }))).toBe('Aberta');
    expect(unitStatusShort(status({ paused: true }))).toBe('Pausada');
    expect(unitStatusShort(status({}))).toBe('Fechada');
  });
});
