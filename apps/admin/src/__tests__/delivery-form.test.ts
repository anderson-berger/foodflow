// Salvar da Entrega: o que mudou, o plano e o Descartar (spec 009b).
import type { Neighborhood } from '@foodflow/contracts';
import { describe, expect, it } from 'vitest';
import {
  dirtyNeighborhoods,
  discardedForms,
  failureText,
  isDirty,
  planSave,
  runSteps,
  type NeighborhoodRows,
  type NewRow,
} from '../modules/units/delivery-form';
import {
  NO_SETTINGS,
  toNeighborhoodForm,
  toSettingsForm,
  type SettingsForm,
} from '../modules/units/settings-form';

const hood = (id: string, name: string, feeCents: number, active = true): Neighborhood => ({
  id,
  name,
  feeCents,
  active,
  kind: 'neighborhood',
  cityIbgeCode: null,
  cityName: null,
  state: null,
  area: null,
  areaSource: null,
  ibgeCode: null,
  sort: 0,
  version: 1,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
});

const saved = {
  settings: {
    ...NO_SETTINGS,
    deliveryMode: 'neighborhoods' as const,
    deliveryMinutes: { min: 30, max: 50 },
    payments: { ...NO_SETTINGS.payments, cash: true },
    version: 2,
  },
  neighborhoods: [hood('a', 'Centro', 300), hood('b', 'Vila Nova', 800), hood('c', 'Parque', 1200)],
};

const untouched = (): { form: SettingsForm; rows: NeighborhoodRows } => ({
  form: toSettingsForm(saved.settings),
  rows: Object.fromEntries(saved.neighborhoods.map((row) => [row.id, toNeighborhoodForm(row)])),
});

describe('dirtyNeighborhoods e isDirty', () => {
  it('nada mudou: não sujo', () => {
    const { form, rows } = untouched();

    expect(dirtyNeighborhoods(saved.neighborhoods, rows)).toEqual([]);
    expect(isDirty(saved, form, rows)).toBe(false);
  });

  it('mudar a taxa de um bairro: sujo, só esse id', () => {
    const { form, rows } = untouched();
    rows.b!.fee = '9,00';

    expect(dirtyNeighborhoods(saved.neighborhoods, rows)).toEqual(['b']);
    expect(isDirty(saved, form, rows)).toBe(true);
  });

  it('mudar e voltar ao valor gravado: não sujo', () => {
    const { form, rows } = untouched();
    rows.b!.fee = '9,00';
    rows.b!.fee = '8,00';

    expect(isDirty(saved, form, rows)).toBe(false);
  });

  it('mudar uma configuração: sujo, sem bairro alterado', () => {
    const { form, rows } = untouched();
    form.minOrder = '25,00';

    expect(dirtyNeighborhoods(saved.neighborhoods, rows)).toEqual([]);
    expect(isDirty(saved, form, rows)).toBe(true);
  });
});

describe('planSave', () => {
  it('configurações primeiro, depois os bairros na ordem da lista', () => {
    const { form, rows } = untouched();
    form.minOrder = '25,00';
    rows.c!.name = ' Parque Novo ';
    rows.a!.active = false;

    expect(planSave(saved, form, rows)).toEqual({
      error: null,
      steps: [
        { kind: 'settings' },
        { kind: 'neighborhood', id: 'a', name: 'Centro' },
        { kind: 'neighborhood', id: 'c', name: 'Parque Novo' },
      ],
    });
  });

  it('só os bairros alterados entram, sem configurações', () => {
    const { form, rows } = untouched();
    rows.b!.fee = '9,00';

    expect(planSave(saved, form, rows)).toEqual({
      error: null,
      steps: [{ kind: 'neighborhood', id: 'b', name: 'Vila Nova' }],
    });
  });

  it('valida tudo antes de gravar: nada vai se um bairro está inválido', () => {
    const { form, rows } = untouched();
    form.minOrder = '25,00';
    rows.b!.fee = 'abc';

    expect(planSave(saved, form, rows)).toEqual({ error: 'Taxa do bairro inválida.' });
  });

  it('modo por bairro sem bairro ativo no formulário não passa', () => {
    const { form, rows } = untouched();
    form.minOrder = '25,00';
    for (const row of Object.values(rows)) row.active = false;

    expect(planSave(saved, form, rows)).toEqual({ error: 'Cadastre um bairro antes.' });
  });
});

describe('runSteps', () => {
  const steps = [
    { kind: 'settings' as const },
    { kind: 'neighborhood' as const, id: 'a', name: 'Centro' },
    { kind: 'neighborhood' as const, id: 'b', name: 'Vila Nova' },
  ];

  it('roda todos em ordem quando tudo grava', async () => {
    const ran: string[] = [];

    const result = await runSteps(steps, (step) => {
      ran.push(step.kind === 'neighborhood' ? step.id : step.kind);
      return Promise.resolve(true);
    });

    expect(result).toEqual({ ok: true });
    expect(ran).toEqual(['settings', 'a', 'b']);
  });

  it('para no primeiro erro e diz qual falhou', async () => {
    const ran: string[] = [];

    const result = await runSteps(steps, (step) => {
      ran.push(step.kind === 'neighborhood' ? step.id : step.kind);
      return Promise.resolve(step.kind === 'settings');
    });

    expect(ran).toEqual(['settings', 'a']);
    expect(result).toEqual({ ok: false, failed: steps[1] });
    expect(failureText(steps[1]!)).toContain('Centro');
  });
});

describe('discardedForms', () => {
  it('devolve o gravado para as configurações e para os bairros', () => {
    const back = discardedForms(saved);

    expect(back.form).toEqual(toSettingsForm(saved.settings));
    expect(back.rows.b).toEqual({
      name: 'Vila Nova',
      fee: '8,00',
      active: true,
    });
  });
});

const CITY = '4106902';
const newHood = (key: string, name: string, fee = '5,00'): NewRow => ({
  key,
  kind: 'neighborhood',
  cityIbgeCode: CITY,
  name,
  fee,
  active: true,
  ibgeCode: null,
});
const newCity = (key: string): NewRow => ({
  key,
  kind: 'city',
  cityIbgeCode: CITY,
  name: 'Curitiba',
  fee: '8,00',
  active: true,
  ibgeCode: null,
});
const inCity = (
  row: Neighborhood,
  kind: 'city' | 'neighborhood' = 'neighborhood',
): Neighborhood => ({
  ...row,
  kind,
  cityIbgeCode: CITY,
  cityName: 'Curitiba',
  state: 'PR',
});

describe('linha nova por cidade (spec 032)', () => {
  it('linha nova suja a tela e entra no plano como create', () => {
    const { form, rows } = untouched();
    const created = [newHood('new-1', ' Batel ')];

    expect(isDirty(saved, form, rows, created)).toBe(true);
    expect(planSave(saved, form, rows, created)).toEqual({
      error: null,
      steps: [{ kind: 'create', key: 'new-1', name: 'Batel' }],
    });
  });

  it('linha nova com taxa inválida não passa', () => {
    const { form, rows } = untouched();

    expect(planSave(saved, form, rows, [newHood('new-1', 'Batel', 'abc')])).toEqual({
      error: 'Taxa do bairro inválida.',
    });
  });

  it('criar e ligar vêm antes das configurações; o resto, depois', () => {
    const { form, rows } = untouched();
    form.minOrder = '25,00';
    rows.a!.fee = '4,00';

    expect(planSave(saved, form, rows, [newHood('new-1', 'Batel')]).error).toBeNull();
    expect(
      (planSave(saved, form, rows, [newHood('new-1', 'Batel')]) as { steps: SaveStepLike[] }).steps,
    ).toEqual([
      { kind: 'create', key: 'new-1', name: 'Batel' },
      { kind: 'settings' },
      { kind: 'neighborhood', id: 'a', name: 'Centro' },
    ]);
  });

  it('reativar uma linha inativa é um PATCH, não uma linha nova', () => {
    const inactive = {
      ...saved,
      neighborhoods: [hood('a', 'Centro', 300, false), hood('b', 'Vila', 800)],
    };
    const rows = Object.fromEntries(
      inactive.neighborhoods.map((row) => [row.id, toNeighborhoodForm(row)]),
    );
    rows.a!.active = true;

    expect(planSave(inactive, toSettingsForm(inactive.settings), rows)).toEqual({
      error: null,
      steps: [{ kind: 'neighborhood', id: 'a', name: 'Centro' }],
    });
  });

  it('modo por bairro conta a linha nova como ativa', () => {
    const none = { ...saved, neighborhoods: [hood('a', 'Centro', 300, false)] };
    const rows = { a: toNeighborhoodForm(none.neighborhoods[0]!) };
    const form = toSettingsForm(none.settings);
    form.minOrder = '25,00';

    expect(planSave(none, form, rows).error).toBe('Cadastre um bairro antes.');
    expect(planSave(none, form, rows, [newHood('new-1', 'Batel')]).error).toBeNull();
  });
});

describe('troca de modo e remover cidade', () => {
  const bairros = {
    ...saved,
    neighborhoods: [inCity(hood('a', 'Centro', 300)), inCity(hood('b', 'Batel', 500))],
  };
  const rowsOf = (list: Neighborhood[]): NeighborhoodRows =>
    Object.fromEntries(list.map((row) => [row.id, toNeighborhoodForm(row)]));

  it('bairros para cidade inteira: só a linha nova; o servidor desliga os bairros', () => {
    const rows = rowsOf(bairros.neighborhoods);
    rows.a!.active = false;
    rows.b!.active = false;

    expect(planSave(bairros, toSettingsForm(bairros.settings), rows, [newCity('new-1')])).toEqual({
      error: null,
      steps: [{ kind: 'create', key: 'new-1', name: 'Curitiba' }],
    });
  });

  it('cidade inteira para bairros: reativar o bairro dispensa desligar a cidade', () => {
    const city = {
      ...saved,
      neighborhoods: [
        inCity(hood('c', 'Curitiba', 800), 'city'),
        inCity(hood('a', 'Centro', 300, false)),
      ],
    };
    const rows = rowsOf(city.neighborhoods);
    rows.c!.active = false;
    rows.a!.active = true;

    expect(planSave(city, toSettingsForm(city.settings), rows)).toEqual({
      error: null,
      steps: [{ kind: 'neighborhood', id: 'a', name: 'Centro' }],
    });
  });

  it('a linha antiga, sem cidade, vale na cidade da loja', () => {
    const old = { ...saved, neighborhoods: [hood('a', 'Centro', 300)] };
    const rows = rowsOf(old.neighborhoods);
    rows.a!.active = false;

    expect(planSave(old, toSettingsForm(old.settings), rows, [newCity('new-1')], CITY)).toEqual({
      error: null,
      steps: [{ kind: 'create', key: 'new-1', name: 'Curitiba' }],
    });
  });

  it('remover a cidade desliga todas as linhas dela (passos de desligar)', () => {
    const rows = rowsOf(bairros.neighborhoods);
    rows.a!.active = false;
    rows.b!.active = false;
    const form = toSettingsForm(bairros.settings);
    form.deliveryMode = 'fixed';
    form.deliveryFee = '5,00';

    expect(planSave(bairros, form, rows)).toEqual({
      error: null,
      steps: [
        { kind: 'settings' },
        { kind: 'neighborhood', id: 'a', name: 'Centro' },
        { kind: 'neighborhood', id: 'b', name: 'Batel' },
      ],
    });
  });

  it('Descartar não guarda linha nova: o formulário volta ao gravado', () => {
    expect(
      isDirty(bairros, toSettingsForm(bairros.settings), rowsOf(bairros.neighborhoods), []),
    ).toBe(false);
  });
});

type SaveStepLike = { kind: string };
