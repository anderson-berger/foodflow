import { BACKGROUNDS, DEFAULT_THEME, PRIMARY_COLORS, type ThemeTokens } from '@foodflow/contracts';
import { describe, expect, it } from 'vitest';
import { contrastRatio, deriveTheme, THEME_SYSTEM_COLORS } from '../src/index.js';
import { mix } from '../src/theme/color.js';

const AA = 4.5;
const lows: Record<string, { ratio: number; where: string }> = {};

function check(pair: string, ratio: number, where: string) {
  const low = lows[pair];
  if (!low || ratio < low.ratio) lows[pair] = { ratio, where };
  expect(ratio, `${where} [${pair}] = ${ratio.toFixed(2)}`).toBeGreaterThanOrEqual(AA);
}

describe('contraste do tema (T1 a T3)', () => {
  for (const color of PRIMARY_COLORS) {
    for (const bg of BACKGROUNDS) {
      const v = deriveTheme({
        ...DEFAULT_THEME,
        primaryColor: color.id,
        background: bg.id,
      });
      const where = `${color.id} x ${bg.id}`;
      it(where, () => {
        const on = v['--ff-on-primary']!;
        for (const key of ['--ff-primary', '--ff-primary-hover', '--ff-primary-pressed'] as const) {
          check('T1 branco sobre ' + key, contrastRatio(on, v[key]!), `${where} ${key}`);
        }
        check(
          'T2 primary sobre fundo',
          contrastRatio(v['--ff-primary']!, v['--ff-background']!),
          where,
        );
        check(
          'T2 primary sobre surface',
          contrastRatio(v['--ff-primary']!, THEME_SYSTEM_COLORS.surface),
          where,
        );
        check(
          'T3 primary sobre soft',
          contrastRatio(v['--ff-primary']!, v['--ff-primary-soft']!),
          where,
        );
        check(
          'T3 ink sobre soft',
          contrastRatio(THEME_SYSTEM_COLORS.ink, v['--ff-primary-soft']!),
          where,
        );
      });
    }
  }
  it('menores valores (informativo)', () => console.info(JSON.stringify(lows, null, 1)));
});

describe('deriveTheme', () => {
  it('T4: tema padrão', () => {
    expect(deriveTheme(DEFAULT_THEME)).toEqual({
      '--ff-primary': '#1E6B47',
      '--ff-primary-hover': '#185639',
      '--ff-primary-pressed': '#12402B',
      '--ff-primary-soft': '#E4EDE9',
      '--ff-on-primary': '#FFFFFF',
      '--ff-background': '#F6F3EE',
      '--ff-font-display': "'Bricolage Grotesque Variable', system-ui, sans-serif",
      '--ff-radius-xs': '6px',
      '--ff-radius-md': '12px',
      '--ff-radius-lg': '16px',
      '--ff-radius-xl': '24px',
      '--ff-radius-pill': '999px',
    });
  });

  it('T5: raios reto e suave', () => {
    const radii = (radius: ThemeTokens['radius']) => {
      const v = deriveTheme({ ...DEFAULT_THEME, radius });
      return ['xs', 'md', 'lg', 'xl', 'pill'].map((k) => v[`--ff-radius-${k}`]);
    };
    expect(radii('reto')).toEqual(['2px', '4px', '4px', '8px', '4px']);
    expect(radii('suave')).toEqual(['4px', '8px', '12px', '16px', '999px']);
  });

  it('T7: contrastRatio e mix', () => {
    const ratio = contrastRatio('#1E6B47', '#FFFFFF');
    expect(ratio).toBeGreaterThanOrEqual(6.4);
    expect(ratio).toBeLessThanOrEqual(6.5);
    expect(mix('#1E6B47', '#000000', 0.2)).toBe('#185639');
  });

  it('T8: cor fora da lista lança erro', () => {
    expect(() =>
      deriveTheme({ ...DEFAULT_THEME, primaryColor: 'rosa' as ThemeTokens['primaryColor'] }),
    ).toThrow();
  });
});
