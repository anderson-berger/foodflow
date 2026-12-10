import type { TenantSituation } from '@foodflow/contracts';
import { describe, expect, it } from 'vitest';
import {
  failuresText,
  lastOrderText,
  ordersMonthText,
  situationBadges,
  situationLine,
  unacceptedText,
} from '../tenants/situation-text';

// Meio-dia local: os dias de calendário não dependem do fuso do teste.
const NOW = new Date(2026, 11, 10, 12, 0);
const at = (day: number, hour = 10, minute = 5) =>
  new Date(2026, 11, day, hour, minute).toISOString();

const situation = (over: Partial<TenantSituation> = {}): TenantSituation => ({
  lastOrderAt: null,
  ordersThisMonth: 0,
  autoCancelledThisMonth: 0,
  failures7d: 0,
  ownerAccess: 'active',
  activeSupport: [],
  ...over,
});

describe('último pedido', () => {
  it('hoje com a hora, ontem, há N dias e nunca', () => {
    expect(lastOrderText(at(10, 9, 5), NOW)).toBe('hoje, 09:05');
    expect(lastOrderText(at(9, 23, 59), NOW)).toBe('ontem');
    expect(lastOrderText(at(5), NOW)).toBe('há 5 dias');
    expect(lastOrderText(null, NOW)).toBe('nunca');
  });
});

describe('números', () => {
  it('zero aparece como 0 e o singular da falha', () => {
    const s = situation();
    expect(ordersMonthText(s)).toBe('0 no mês');
    expect(unacceptedText(s)).toBe('0 sem aceite');
    expect(failuresText(s)).toBe('0 falhas');
    expect(failuresText(situation({ failures7d: 1 }))).toBe('1 falha');
  });

  it('a linha do celular', () => {
    const s = situation({ lastOrderAt: at(9), ordersThisMonth: 12, autoCancelledThisMonth: 1 });
    expect(situationLine(s, NOW)).toBe(
      'Último pedido: ontem · 12 no mês · 1 sem aceite · 0 falhas',
    );
  });
});

describe('selos', () => {
  it('nenhum, acesso pendente e suporte ativo', () => {
    expect(situationBadges(situation())).toEqual([]);
    const both = situationBadges(
      situation({
        ownerAccess: 'pending',
        activeSupport: [{ accountId: 'a', name: 'Ana' }],
      }),
    );
    expect(both.map((b) => b.label)).toEqual(['Acesso pendente', 'Suporte ativo']);
  });
});
