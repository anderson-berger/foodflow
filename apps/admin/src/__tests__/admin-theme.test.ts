// Tokens do tema do admin (spec 009b).
import { PRIMARY_COLORS, type FontId, type PrimaryColorId } from '@foodflow/contracts';
import { describe, expect, it } from 'vitest';
import { adminThemeVars } from '../theme/admin-theme';

describe('adminThemeVars', () => {
  it.each(PRIMARY_COLORS.map((color) => [color.id, color.hex] as const))(
    '%s: --ff-primary é o hex da lista',
    (id, hex) => {
      expect(adminThemeVars({ primaryColor: id, font: 'dm-sans' })['--ff-primary']).toBe(hex);
    },
  );

  it('Vinho: hover, pressionada, suave forte, suave e fundo', () => {
    const vars = adminThemeVars({ primaryColor: 'vinho', font: 'fraunces' });

    expect(vars).toMatchObject({
      '--ff-primary': '#8D303B',
      '--ff-primary-hover': '#71262F',
      '--ff-primary-pressed': '#551D23',
      '--ff-primary-soft-strong': '#EFE2E4',
      '--ff-primary-soft': '#F6EEEF',
      '--ff-bg': '#FAF7F7',
    });
  });

  it('a fonte vira a família Variable com DM Sans de reserva', () => {
    expect(adminThemeVars({ primaryColor: 'vinho', font: 'fraunces' })['--ff-font-display']).toBe(
      "'Fraunces Variable', 'DM Sans Variable', sans-serif",
    );
  });

  it('id fora da lista lança erro', () => {
    expect(() =>
      adminThemeVars({ primaryColor: 'rosa' as PrimaryColorId, font: 'dm-sans' }),
    ).toThrow('Cor primária fora da lista');
    expect(() => adminThemeVars({ primaryColor: 'vinho', font: 'comic' as FontId })).toThrow(
      'Fonte fora da lista',
    );
  });
});
