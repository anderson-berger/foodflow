import { describe, expect, it } from 'vitest';
import {
  BACKGROUNDS,
  DEFAULT_THEME,
  FONTS,
  ImageUploadRequest,
  PRIMARY_COLORS,
  PutThemeInput,
  RADII,
  ThemeTokens,
} from '../src/index.js';

// WCAG 2.x: luminância relativa e razão de contraste.
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

describe('contraste (V7)', () => {
  it('controle: Manjericão contra branco fica entre 6,4 e 6,5', () => {
    const ratio = contrast('#1E6B47', '#FFFFFF');
    expect(ratio).toBeGreaterThanOrEqual(6.4);
    expect(ratio).toBeLessThanOrEqual(6.5);
  });

  it('toda cor primária tem 4,5:1 com branco e com cada fundo', () => {
    for (const color of PRIMARY_COLORS) {
      expect(contrast(color.hex, '#FFFFFF'), `${color.id} x branco`).toBeGreaterThanOrEqual(4.5);
      for (const bg of BACKGROUNDS) {
        expect(contrast(color.hex, bg.hex), `${color.id} x ${bg.id}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
});

describe('listas', () => {
  it('T1: ids únicos em kebab-case e hex em #RRGGBB maiúsculo', () => {
    for (const list of [PRIMARY_COLORS, BACKGROUNDS, FONTS, RADII]) {
      const ids = list.map((item) => item.id);
      expect(new Set(ids).size).toBe(ids.length);
      for (const id of ids) expect(id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    }
    for (const item of [...PRIMARY_COLORS, ...BACKGROUNDS]) {
      expect(item.hex).toMatch(/^#[0-9A-F]{6}$/);
    }
  });

  it('T6: tamanhos das listas', () => {
    expect(PRIMARY_COLORS.length).toBeGreaterThanOrEqual(8);
    expect(PRIMARY_COLORS.length).toBeLessThanOrEqual(12);
    expect(FONTS.length).toBeGreaterThanOrEqual(6);
    expect(FONTS.length).toBeLessThanOrEqual(8);
    expect(BACKGROUNDS).toHaveLength(3);
    expect(RADII).toHaveLength(3);
  });
});

describe('schemas', () => {
  it('T2: DEFAULT_THEME é válido e é o tema padrão', () => {
    expect(ThemeTokens.parse(DEFAULT_THEME)).toEqual({
      primaryColor: 'manjericao',
      background: 'farinha',
      font: 'bricolage-grotesque',
      radius: 'arredondado',
    });
  });

  it('T3: cor fora da lista ou hex no lugar do id falha', () => {
    expect(ThemeTokens.safeParse({ ...DEFAULT_THEME, primaryColor: 'rosa' }).success).toBe(false);
    expect(ThemeTokens.safeParse({ ...DEFAULT_THEME, primaryColor: '#1E6B47' }).success).toBe(
      false,
    );
  });

  it('T4: PutThemeInput exige version >= 0', () => {
    expect(PutThemeInput.safeParse(DEFAULT_THEME).success).toBe(false);
    expect(PutThemeInput.safeParse({ ...DEFAULT_THEME, version: -1 }).success).toBe(false);
    expect(PutThemeInput.safeParse({ ...DEFAULT_THEME, version: 0 }).success).toBe(true);
  });

  it('T5: ImageUploadRequest recusa png e aceita webp', () => {
    expect(ImageUploadRequest.safeParse({ contentType: 'image/png' }).success).toBe(false);
    expect(ImageUploadRequest.safeParse({ contentType: 'image/webp' }).success).toBe(true);
  });
});
