// S1 a S3 (tarefa cupons/api-admin; spec 008, C10).
import { describe, expect, it } from 'vitest';
import { couponSituation, localDate } from '../coupons.situation.js';

const open = { active: true, startsOn: null, endsOn: null, maxUses: null };

describe('S1. localDate', () => {
  it('usa o fuso do restaurante', () => {
    const tz = 'America/Sao_Paulo';
    expect(localDate(new Date('2027-01-01T02:30:00Z'), tz)).toBe('2026-12-31');
    expect(localDate(new Date('2027-01-01T03:00:00Z'), tz)).toBe('2027-01-01');
  });
});

describe('S2. couponSituation', () => {
  const today = '2027-01-10';

  it('pausado vence tudo', () => {
    const c = { ...open, active: false, startsOn: '2027-02-01', endsOn: '2026-01-01' };
    expect(couponSituation(c, 0, today)).toBe('paused');
  });

  it('antes do início, depois do fim e esgotado', () => {
    expect(couponSituation({ ...open, startsOn: '2027-01-11' }, 0, today)).toBe('scheduled');
    expect(couponSituation({ ...open, endsOn: '2027-01-09' }, 0, today)).toBe('expired');
    expect(couponSituation({ ...open, maxUses: 3 }, 3, today)).toBe('exhausted');
  });

  it('endsOn e startsOn iguais a hoje ainda valem', () => {
    expect(couponSituation({ ...open, endsOn: today }, 0, today)).toBe('active');
    expect(couponSituation({ ...open, startsOn: today }, 0, today)).toBe('active');
  });
});

describe('S3. sem limites', () => {
  it('sem datas e sem maxUses, 1 000 usos continua ativo', () => {
    expect(couponSituation(open, 1000, '2027-01-10')).toBe('active');
  });
});
