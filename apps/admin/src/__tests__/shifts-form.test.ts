// Semana de turnos (spec 009b): "sujo", ligar e desligar o dia, Descartar.
import type { Shift } from '@foodflow/contracts';
import { describe, expect, it, vi } from 'vitest';
import { setDayOpen, toWeekForm, weekDirty } from '../modules/units/shifts-form';
import { useUnitForm } from '../modules/units/useUnits';
import { api } from './api-mock';
import { unit } from './fixtures';

vi.mock('../boot/api', () => import('./api-mock'));

const saved: Shift[] = [{ weekday: 1, opensAt: 1080, closesAt: 1380 }];

describe('weekDirty', () => {
  it('a semana como gravada não está suja', () => {
    expect(weekDirty(saved, toWeekForm(saved))).toBe(false);
    expect(weekDirty([], toWeekForm([]))).toBe(false);
  });

  it('mudar uma hora suja; voltar ao gravado limpa', () => {
    const week = toWeekForm(saved);
    week[1]![0]!.closes = '23:30';
    expect(weekDirty(saved, week)).toBe(true);
    week[1]![0]!.closes = '23:00';
    expect(weekDirty(saved, week)).toBe(false);
  });
});

describe('setDayOpen', () => {
  it('ligar um dia sem turno cria um turno vazio para preencher', () => {
    const week = toWeekForm([]);
    setDayOpen(week, 2, true);
    expect(week[2]).toEqual([{ opens: '', closes: '' }]);
    expect(weekDirty([], week)).toBe(true);
  });

  it('ligar um dia que já tem turnos não mexe neles', () => {
    const week = toWeekForm(saved);
    setDayOpen(week, 1, true);
    expect(week[1]).toEqual([{ opens: '18:00', closes: '23:00' }]);
  });

  it('desligar o dia limpa os turnos e sujo vira limpo ao religar o gravado', () => {
    const week = toWeekForm(saved);
    setDayOpen(week, 1, false);
    expect(week[1]).toEqual([]);
    expect(weekDirty(saved, week)).toBe(true);
    expect(weekDirty(saved, toWeekForm(saved))).toBe(false);
  });
});

describe('formulário da unidade: dirty e discard', () => {
  it('muda → sujo; descartar volta ao gravado', async () => {
    const current = unit({ phone: '1133334444', addressLine: 'Rua A, 1' });
    api.getUnit.mockResolvedValue(current);
    const { form, dirty, discard, load } = useUnitForm(current.id);
    await load();
    expect(dirty.value).toBe(false);

    form.name = 'Outro nome';
    expect(dirty.value).toBe(true);

    discard();
    expect(form.name).toBe(current.name);
    expect(dirty.value).toBe(false);
  });

  it('criar nunca é "sujo"', () => {
    const { form, dirty } = useUnitForm();
    form.name = 'Centro';
    expect(dirty.value).toBe(false);
  });
});
