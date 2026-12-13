// Salvar da Entrega: o que mudou, o plano e o Descartar (spec 009b).
import type { GeoPolygon, Neighborhood } from '@foodflow/contracts';
import { describe, expect, it } from 'vitest';
import {
  dirtyNeighborhoods,
  discardedForms,
  failureText,
  isDirty,
  outlineChange,
  planSave,
  runSteps,
  type NeighborhoodRows,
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

const triangle: GeoPolygon = {
  type: 'Polygon',
  coordinates: [
    [
      [-46.1, -23.1],
      [-46.2, -23.1],
      [-46.2, -23.2],
      [-46.1, -23.1],
    ],
  ],
};

describe('área do bairro', () => {
  it('desenhar um contorno suja só esse bairro e entra no plano', () => {
    const { form, rows } = untouched();
    rows.b!.area = triangle;

    expect(dirtyNeighborhoods(saved.neighborhoods, rows)).toEqual(['b']);
    expect(planSave(saved, form, rows)).toEqual({
      error: null,
      steps: [{ kind: 'neighborhood', id: 'b', name: 'Vila Nova' }],
    });
  });

  it('apagar o contorno gravado suja; voltar ao gravado limpa', () => {
    const withArea = { ...saved, neighborhoods: [{ ...hood('a', 'Centro', 300), area: triangle }] };
    const rows = { a: toNeighborhoodForm(withArea.neighborhoods[0]!) };
    rows.a.area = null;
    expect(dirtyNeighborhoods(withArea.neighborhoods, rows)).toEqual(['a']);
    rows.a.area = structuredClone(triangle);
    expect(dirtyNeighborhoods(withArea.neighborhoods, rows)).toEqual([]);
  });

  it('contorno com menos de 3 cantos não passa', () => {
    const { form, rows } = untouched();
    rows.b!.area = {
      type: 'Polygon',
      coordinates: [
        [
          [0, 0],
          [1, 1],
          [0, 0],
        ],
      ],
    };

    expect(planSave(saved, form, rows)).toEqual({
      error: 'O contorno precisa de pelo menos 3 cantos.',
    });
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
      ran.push(step.kind === 'settings' ? 'settings' : step.id);
      return Promise.resolve(true);
    });

    expect(result).toEqual({ ok: true });
    expect(ran).toEqual(['settings', 'a', 'b']);
  });

  it('para no primeiro erro e diz qual falhou', async () => {
    const ran: string[] = [];

    const result = await runSteps(steps, (step) => {
      ran.push(step.kind === 'settings' ? 'settings' : step.id);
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
      area: null,
      ibgeCode: null,
    });
  });
});

describe('bairro oficial do IBGE (spec 031)', () => {
  const official = {
    type: 'Polygon',
    coordinates: [
      [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 0],
      ],
    ],
  } satisfies GeoPolygon;

  it('"Usar em": põe o código e a área, suja o bairro e manda só o código', () => {
    const { rows } = untouched();
    rows.b!.area = official;
    rows.b!.ibgeCode = '4106902001';

    expect(dirtyNeighborhoods(saved.neighborhoods, rows)).toEqual(['b']);
    expect(outlineChange(saved.neighborhoods[1]!, rows.b!)).toEqual({ ibgeCode: '4106902001' });
  });

  it('Descartar volta ao contorno e ao código gravados', () => {
    const { rows } = untouched();
    rows.b!.area = official;
    rows.b!.ibgeCode = '4106902001';

    expect(discardedForms(saved).rows.b).toMatchObject({ area: null, ibgeCode: null });
  });

  it('editar os cantos de um bairro IBGE limpa o código e manda o desenho', () => {
    const fromIbge = { ...hood('a', 'Centro', 300), area: official, ibgeCode: '4106902001' };
    const edited = { ...toNeighborhoodForm(fromIbge), ibgeCode: null, area: triangle };

    expect(outlineChange(fromIbge, edited)).toEqual({ area: triangle });
    expect(outlineChange(fromIbge, toNeighborhoodForm(fromIbge))).toEqual({});
  });
});
