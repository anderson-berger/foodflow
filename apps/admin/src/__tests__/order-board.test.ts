// Painel de pedidos: regras puras (spec 006, 11.1).
import type { OrderStatus } from '@foodflow/contracts';
import { describe, expect, it } from 'vitest';
import {
  cardView,
  columnOf,
  groupByColumn,
  mergeOrders,
  pruneClosed,
} from '../modules/orders/order-board';
import { staffOrder } from './fixtures';

const NOW = '2026-12-04T15:00:00.000Z';
const hoursAgo = (h: number) => new Date(Date.parse(NOW) - h * 3_600_000).toISOString();

describe('mergeOrders', () => {
  it('M1: fica a versão maior; a menor é ignorada; o novo entra', () => {
    const a = staffOrder({ version: 2 });
    const b = staffOrder({ version: 2 });
    const fresh = staffOrder();
    const merged = mergeOrders([a, b], [{ ...a, version: 3 }, { ...b, version: 1 }, fresh]);
    const byId = new Map(merged.map((o) => [o.id, o.version]));

    expect(byId.get(a.id)).toBe(3);
    expect(byId.get(b.id)).toBe(2);
    expect(byId.has(fresh.id)).toBe(true);
    expect(merged).toHaveLength(3);
  });

  it('empate: fica o que já estava', () => {
    const a = staffOrder({ version: 2 });
    const same = { ...a, notes: 'outro' };

    expect(mergeOrders([a], [same])[0]).toBe(a);
  });
});

describe('groupByColumn', () => {
  const statuses: OrderStatus[] = [
    'completed',
    'out_for_delivery',
    'pending',
    'rejected',
    'preparing',
    'cancelled',
    'ready',
    'accepted',
  ];

  it('M4: cada status na sua coluna', () => {
    const orders = statuses.map((status) => staffOrder({ status }));
    const columns = groupByColumn(orders);
    const of = (c: keyof typeof columns) => columns[c].map((o) => o.status).sort();

    expect(of('new')).toEqual(['pending']);
    expect(of('in_progress')).toEqual(['accepted', 'preparing']);
    expect(of('ready')).toEqual(['out_for_delivery', 'ready']);
    expect(of('closed')).toEqual(['cancelled', 'completed', 'rejected']);
    expect(statuses.every((s) => columnOf(s))).toBe(true);
  });

  it('M4: abertos do mais antigo ao mais novo; encerrados do mais recente ao mais antigo', () => {
    const late = staffOrder({ createdAt: hoursAgo(1) });
    const early = staffOrder({ createdAt: hoursAgo(3) });
    const middle = staffOrder({ createdAt: hoursAgo(2) });
    const done1 = staffOrder({ status: 'completed', finishedAt: hoursAgo(5) });
    const done2 = staffOrder({ status: 'cancelled', finishedAt: hoursAgo(1) });
    const done3 = staffOrder({ status: 'rejected', finishedAt: hoursAgo(3) });
    const columns = groupByColumn([late, early, middle, done1, done2, done3]);

    expect(columns.new.map((o) => o.id)).toEqual([early.id, middle.id, late.id]);
    expect(columns.closed.map((o) => o.id)).toEqual([done2.id, done3.id, done1.id]);
  });

  it('as quatro colunas existem mesmo vazias', () => {
    expect(groupByColumn([])).toEqual({ new: [], in_progress: [], ready: [], closed: [] });
  });
});

describe('pruneClosed', () => {
  it('M5: sai só o encerrado há 13 h', () => {
    const recent = staffOrder({ status: 'completed', finishedAt: hoursAgo(11) });
    const old = staffOrder({ status: 'completed', finishedAt: hoursAgo(13) });
    const open = staffOrder({ createdAt: hoursAgo(20) });

    expect(pruneClosed([recent, old, open], NOW)).toEqual([recent, open]);
  });
});

describe('cardView', () => {
  const at = (ms: number) => new Date(Date.parse(NOW) - ms).toISOString();

  it('M6: primeiro nome, lugar, Pix pendente e minutos inteiros', () => {
    const pickup = cardView(staffOrder({ createdAt: at(7 * 60_000 + 59_000) }), NOW);
    const noArea = cardView(staffOrder({ fulfillment: 'delivery' }), NOW);
    const area = cardView(staffOrder({ fulfillment: 'delivery', neighborhoodName: 'Centro' }), NOW);
    const pending = cardView(staffOrder({ paymentMethod: 'pix', paymentStatus: 'pending' }), NOW);
    const paid = cardView(staffOrder({ paymentMethod: 'pix', paymentStatus: 'paid' }), NOW);

    expect(pickup.firstName).toBe('Maria');
    expect(pickup.place).toBe('Retirada');
    expect(pickup.minutes).toBe(7);
    expect(noArea.place).toBe('Entrega');
    expect(area.place).toBe('Centro');
    expect(pending.pixPending).toBe(true);
    expect(pending.payment).toBe('Pix');
    expect(paid.pixPending).toBe(false);
  });

  it('N6: cancela em N min, só em pending e com prazo', () => {
    const due = (ms: number) => new Date(Date.parse(NOW) + ms).toISOString();
    const pending = staffOrder({ autoCancelAt: due(9 * 60_000 + 10_000) });

    expect(cardView(pending, NOW).cancelInMinutes).toBe(10);
    expect(cardView({ ...pending, status: 'accepted' }, NOW).cancelInMinutes).toBeNull();
    expect(cardView(staffOrder({ autoCancelAt: null }), NOW).cancelInMinutes).toBeNull();
    expect(cardView(staffOrder({ autoCancelAt: due(-60_000) }), NOW).cancelInMinutes).toBe(0);
  });

  it('minutos nunca ficam negativos', () => {
    expect(cardView(staffOrder({ createdAt: at(-60_000) }), NOW).minutes).toBe(0);
  });
});
