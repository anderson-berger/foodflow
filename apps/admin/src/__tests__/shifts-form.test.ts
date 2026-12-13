// Semana de turnos (spec 009b): "sujo", ligar e desligar o dia, Descartar.
import type { Shift } from '@foodflow/contracts';
import { describe, expect, it, vi } from 'vitest';
import { openingState } from '@foodflow/opening-hours';
import {
  applyTemplate,
  copyDays,
  dayErrors,
  localNow,
  setDayOpen,
  timelineBars,
  toShifts,
  toWeekForm,
  weekDirty,
  weeklySummary,
  type ShiftRow,
} from '../modules/units/shifts-form';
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
  it('ligar um dia sem turno cria 18:00–23:00', () => {
    const week = toWeekForm([]);
    setDayOpen(week, 2, true);
    expect(week[2]).toEqual([{ opens: '18:00', closes: '23:00' }]);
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

const row = (opens: string, closes: string) => ({ opens, closes });

describe('setDayOpen com cache da sessão', () => {
  it('desligar guarda os turnos e ligar restaura', () => {
    const week = toWeekForm([
      { weekday: 3, opensAt: 660, closesAt: 900 },
      { weekday: 3, opensAt: 1080, closesAt: 1380 },
    ]);
    const cache = new Map<number, ShiftRow[]>();

    setDayOpen(week, 3, false, cache);
    expect(week[3]).toEqual([]);
    setDayOpen(week, 3, true, cache);

    expect(week[3]).toEqual([row('11:00', '15:00'), row('18:00', '23:00')]);
  });

  it('ligar sem nada guardado cria 18:00–23:00', () => {
    const week = toWeekForm([]);
    setDayOpen(week, 0, true, new Map());
    expect(week[0]).toEqual([row('18:00', '23:00')]);
  });
});

describe('dayErrors', () => {
  it('semana vazia: nenhum erro', () => {
    expect(dayErrors(toWeekForm([]))).toEqual(Array(7).fill(null));
  });

  it('hora inválida e mais de 3 turnos no mesmo dia', () => {
    const week = toWeekForm([]);
    week[1] = [row('', '23:00')];
    week[2] = [
      row('08:00', '09:00'),
      row('10:00', '11:00'),
      row('12:00', '13:00'),
      row('14:00', '15:00'),
    ];
    const errors = dayErrors(week);
    expect(errors[1]).toBe('Hora inválida');
    expect(errors[2]).toBe('No máximo 3 turnos por dia');
  });

  it('turnos que se sobrepõem no mesmo dia', () => {
    const week = toWeekForm([]);
    week[4] = [row('11:00', '15:00'), row('14:00', '18:00')];
    expect(dayErrors(week)[4]).toBe('Turnos se sobrepõem');
  });

  it('sexta 18:00–00:30 é válida; sábado 00:00–02:00 dá erro em sábado', () => {
    const week = toWeekForm([]);
    week[5] = [row('18:00', '00:30')];
    expect(dayErrors(week)).toEqual(Array(7).fill(null));

    week[6] = [row('00:00', '02:00')];
    const errors = dayErrors(week);
    expect(errors[6]).toBe('Começa antes de fechar o turno de sexta');
    expect(errors[5]).toBeNull();
  });

  it('sábado que vira o dia vale contra o domingo', () => {
    const week = toWeekForm([]);
    week[6] = [row('20:00', '01:00')];
    week[0] = [row('00:30', '03:00')];
    expect(dayErrors(week)[0]).toBe('Começa antes de fechar o turno de sábado');
  });

  it('o erro do dia anterior não vira erro do seguinte', () => {
    const week = toWeekForm([]);
    week[1] = [row('', '10:00')];
    week[2] = [row('08:00', '09:00')];
    expect(dayErrors(week)).toEqual([null, 'Hora inválida', null, null, null, null, null]);
  });

  it('o toShifts segue como barreira final', () => {
    const week = toWeekForm([]);
    week[5] = [row('18:00', '00:30')];
    week[6] = [row('00:00', '02:00')];
    expect(toShifts(week)).toBe('Turnos sobrepostos');
  });
});

describe('sexta 18:00–00:30 no opening-hours', () => {
  it('sábado às 00:15 a loja está aberta', () => {
    const shifts = [{ weekday: 5, opensAt: 1080, closesAt: 30 }];
    // Sábado 00:15 em São Paulo (UTC-3) = 03:15 UTC.
    const state = openingState(shifts, 'America/Sao_Paulo', new Date('2026-12-05T03:15:00Z'), null);
    expect(state.open).toBe(true);
  });
});

describe('weeklySummary', () => {
  it('semana vazia', () => {
    expect(weeklySummary(toWeekForm([]))).toBe('Nenhum dia aberto');
  });

  it('conta dias e horas, com vírgula; 24 horas vale 24', () => {
    const week = toWeekForm([]);
    for (const day of [2, 3, 4, 5, 6]) week[day] = [row('18:00', '23:30')];
    week[0] = [row('18:00', '23:30')];
    expect(weeklySummary(week)).toBe('6 dias abertos · 33 h por semana');

    week[1] = [row('00:00', '00:00')];
    expect(weeklySummary(week)).toBe('7 dias abertos · 57 h por semana');
  });

  it('um dia, meia hora', () => {
    const week = toWeekForm([]);
    week[3] = [row('18:00', '19:30')];
    expect(weeklySummary(week)).toBe('1 dia aberto · 1,5 h por semana');
  });
});

describe('timelineBars', () => {
  it('turno noturno: 18:00–00:30 ocupa de 50% a 77%', () => {
    const [bar] = timelineBars([row('18:00', '00:30')]);
    expect(bar!.left).toBeCloseTo(50);
    expect(bar!.width).toBeCloseTo((390 / 1440) * 100);
  });

  it('o que cai antes das 06:00 é cortado', () => {
    expect(timelineBars([row('02:00', '05:00')])).toEqual([]);
    const [bar] = timelineBars([row('04:00', '08:00')]);
    expect(bar!.left).toBe(0);
    expect(bar!.width).toBeCloseTo((120 / 1440) * 100);
  });

  it('hora inválida não desenha', () => {
    expect(timelineBars([row('', '08:00')])).toEqual([]);
  });
});

describe('modelos e copyDays', () => {
  it('Só jantar: terça a domingo, 18:00–23:30', () => {
    const week = applyTemplate('dinner');
    expect(week[1]).toEqual([]);
    for (const day of [2, 3, 4, 5, 6, 0]) expect(week[day]).toEqual([row('18:00', '23:30')]);
  });

  it('Almoço e jantar: segunda a sábado, dois turnos; domingo fechado', () => {
    const week = applyTemplate('lunch-dinner');
    expect(week[0]).toEqual([]);
    for (const day of [1, 2, 3, 4, 5, 6]) {
      expect(week[day]).toEqual([row('11:00', '14:30'), row('18:00', '23:00')]);
    }
    expect(dayErrors(week)).toEqual(Array(7).fill(null));
  });

  it('copyDays copia só para os dias pedidos, sem compartilhar objetos', () => {
    const week = toWeekForm([]);
    week[1] = [row('11:00', '14:00')];
    const copied = copyDays(week, 1, [3, 5]);
    expect(copied[3]).toEqual(week[1]);
    expect(copied[5]).toEqual(week[1]);
    expect(copied[2]).toEqual([]);
    expect(copied[3]![0]).not.toBe(copied[1]![0]);
    expect(week[3]).toEqual([]);
  });
});

describe('localNow', () => {
  it('usa o fuso da loja, e não o da máquina', () => {
    // 03:30 UTC de sexta: ainda quinta 23:30 em Manaus (UTC-4); 00:30 de sexta em São Paulo (UTC-3).
    const now = new Date('2026-12-04T03:30:00Z');
    expect(localNow('America/Manaus', now)).toEqual({ weekday: 4, minute: 23 * 60 + 30 });
    expect(localNow('America/Sao_Paulo', now)).toEqual({ weekday: 5, minute: 30 });
  });
});
