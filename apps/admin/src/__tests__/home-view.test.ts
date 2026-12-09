// Textos do Início (spec 009b).
import { describe, expect, it } from 'vitest';
import {
  deliveryShortcutText,
  greeting,
  menuShortcutText,
  pendingSentence,
  waitingText,
} from '../modules/home/home-view';

describe('greeting', () => {
  it.each([
    [5, 'Bom dia'],
    [12, 'Boa tarde'],
    [18, 'Boa noite'],
    [23, 'Boa noite'],
    [3, 'Boa noite'],
  ])('às %i h: %s', (hour, text) => {
    expect(greeting(hour)).toBe(text);
  });
});

describe('pendingSentence', () => {
  it('0, 1 e 3 pedidos', () => {
    expect(pendingSentence(0)).toBe('Nenhum pedido esperando você.');
    expect(pendingSentence(1)).toBe('Um pedido está esperando você aceitar.');
    expect(pendingSentence(3)).toBe('3 pedidos estão esperando você aceitar.');
  });
});

describe('atalhos', () => {
  it('Cardápio com e sem dados', () => {
    expect(menuShortcutText(12, 1)).toBe('12 sabores · 1 produto');
    expect(menuShortcutText(null, 4)).toBe('Sabores e produtos');
  });

  it('Entrega: bairros, modo ou linha fixa', () => {
    expect(deliveryShortcutText({ mode: 'neighborhoods', neighborhoods: 3, pickup: true })).toBe(
      '3 bairros',
    );
    expect(deliveryShortcutText({ mode: 'fixed', neighborhoods: 0, pickup: true })).toBe(
      'Taxa fixa',
    );
    expect(deliveryShortcutText({ mode: 'off', neighborhoods: 0, pickup: true })).toBe(
      'Só retirada',
    );
    expect(deliveryShortcutText(null)).toBe('Taxas e retirada');
  });
});

describe('waitingText', () => {
  const now = new Date('2026-01-01T12:00:00.000Z');
  it('agora, minutos e horas', () => {
    expect(waitingText('2026-01-01T11:59:40.000Z', now)).toBe('agora');
    expect(waitingText('2026-01-01T11:55:00.000Z', now)).toBe('há 5 min');
    expect(waitingText('2026-01-01T09:00:00.000Z', now)).toBe('há 3 h');
  });
});
