// Os textos da loja sobre o funcionamento (spec 005, seção 11), sem tela. Hora local.
import { DEFAULT_THEME, type PublicStore } from '@foodflow/contracts';
import { describe, expect, it } from 'vitest';
import { deliverySummary, paymentNames, primaryUnit, statusText, weekRows } from '../src/index.js';
import { formatCents } from '../src/index.js';
import { FORNO_ALTO_STORE } from '../testing/index.js';

type Unit = PublicStore['units'][number];

// Quinta-feira, 12:00, no relógio local do teste.
const NOW = new Date(2026, 11, 3, 12, 0);
const at = (days: number, hour: number, minute = 0) =>
  new Date(2026, 11, 3 + days, hour, minute).toISOString();

const status = (patch: Partial<Unit['status']>): Unit['status'] => ({
  open: false,
  paused: false,
  closesAt: null,
  opensAt: null,
  ...patch,
});

const base = FORNO_ALTO_STORE.units[0]!;
const unit = (patch: Partial<Unit>): Unit => ({ ...base, ...patch });

describe('statusText', () => {
  it('aberta, pausada, fechada hoje, amanhã, noutro dia e sem turno', () => {
    expect(statusText(status({ open: true, closesAt: at(0, 23, 30) }), NOW)).toBe(
      'Aberta · fecha às 23:30',
    );
    expect(statusText(status({ paused: true, opensAt: at(0, 21, 10) }), NOW)).toBe(
      'Pausada · volta às 21:10',
    );
    expect(statusText(status({ opensAt: at(0, 18) }), NOW)).toBe('Fechada · abre hoje às 18:00');
    expect(statusText(status({ opensAt: at(1, 18) }), NOW)).toBe('Fechada · abre amanhã às 18:00');
    // Quinta + 2 dias = sábado.
    expect(statusText(status({ opensAt: at(2, 18) }), NOW)).toBe('Fechada · abre sábado às 18:00');
    expect(statusText(status({}), NOW)).toBe('Fechada');
  });

  it('aberta sem horário de fechar, e o dia de semana de quatro dias adiante', () => {
    expect(statusText(status({ open: true }), NOW)).toBe('Aberta');
    expect(statusText(status({ opensAt: at(4, 18) }), NOW)).toBe('Fechada · abre segunda às 18:00');
  });
});

describe('primaryUnit', () => {
  const closed = unit({ name: 'Fechada', status: status({}) });
  const open = unit({ name: 'Aberta', status: status({ open: true }) });

  it('a primeira aberta; sem nenhuma, a primeira; sem unidades, null', () => {
    expect(
      primaryUnit({
        storeName: 'X',
        appearance: { theme: DEFAULT_THEME, logoUrl: null, coverUrl: null },
        featuredCoupon: null,
        units: [closed, open],
      }),
    ).toBe(open);
    expect(
      primaryUnit({
        storeName: 'X',
        appearance: { theme: DEFAULT_THEME, logoUrl: null, coverUrl: null },
        featuredCoupon: null,
        units: [closed, unit({ name: 'Outra', status: status({}) })],
      }),
    ).toBe(closed);
    expect(
      primaryUnit({
        storeName: 'X',
        appearance: { theme: DEFAULT_THEME, logoUrl: null, coverUrl: null },
        featuredCoupon: null,
        units: [],
      }),
    ).toBeNull();
  });
});

describe('deliverySummary', () => {
  const minutes = { min: 45, max: 70 };

  it('taxa fixa, tempo, pedido mínimo e retirada, nessa ordem', () => {
    const fixed = unit({
      delivery: { mode: 'fixed', feeCents: 700, neighborhoods: [], minutes },
      minOrderCents: 2000,
      pickup: { enabled: true, minutes: { min: 20, max: 30 } },
    });
    expect(deliverySummary(fixed)).toEqual([
      `Entrega ${formatCents(700)}`,
      '45–70 min',
      `Pedido mínimo ${formatCents(2000)}`,
      'Retirada no balcão',
    ]);
  });

  it('por bairro: a partir do menor', () => {
    const hood = (feeCents: number) => ({ id: base.id, name: `B${feeCents}`, feeCents });
    const byHood = unit({
      delivery: {
        mode: 'neighborhoods',
        feeCents: null,
        neighborhoods: [hood(500), hood(300)],
        minutes,
      },
    });
    expect(deliverySummary(byHood)).toEqual([
      `Entrega a partir de ${formatCents(300)}`,
      '45–70 min',
    ]);
  });

  it('sem entrega, só a retirada; mínimo 0 não aparece', () => {
    const pickupOnly = unit({ pickup: { enabled: true, minutes: null }, minOrderCents: 0 });
    expect(deliverySummary(pickupOnly)).toEqual(['Retirada no balcão']);
    expect(deliverySummary(unit({}))).toEqual([]);
  });
});

describe('paymentNames', () => {
  it('só os ligados, na ordem', () => {
    const all = { cash: true, pix: true, credit: true, debit: true, mealVoucher: true };
    expect(paymentNames(all)).toEqual([
      'Dinheiro',
      'Pix',
      'Cartão de crédito',
      'Cartão de débito',
      'Vale-refeição',
    ]);
    expect(paymentNames({ ...all, cash: false, credit: false })).toEqual([
      'Pix',
      'Cartão de débito',
      'Vale-refeição',
    ]);
  });
});

describe('weekRows', () => {
  it('7 linhas a partir de hoje, com turno que vira o dia, 24 h e dia sem turno', () => {
    const week = [
      { weekday: 4, opensAt: 1080, closesAt: 120 }, // quinta 18:00 às 02:00
      { weekday: 5, opensAt: 0, closesAt: 0 }, // sexta, 24 h
      { weekday: 6, opensAt: 1080, closesAt: 1410 },
      { weekday: 6, opensAt: 660, closesAt: 900 },
    ];
    const rows = weekRows(week, NOW);

    expect(rows.map((row) => row.label)).toEqual([
      'Hoje',
      'Amanhã',
      'Sábado',
      'Domingo',
      'Segunda',
      'Terça',
      'Quarta',
    ]);
    expect(rows.map((row) => row.text)).toEqual([
      '18:00 às 02:00 (vira o dia)',
      '24 horas',
      '11:00 às 15:00, 18:00 às 23:30',
      'Fechado',
      'Fechado',
      'Fechado',
      'Fechado',
    ]);
  });
});
