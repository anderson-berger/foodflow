// Tokens do tema do admin (spec 009b, seção Tema). Função pura: sem DOM, sem Quasar.
import { FONTS, PRIMARY_COLORS, type ThemeTokens } from '@foodflow/contracts';

function channels(hex: string): [number, number, number] {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
}

/** Mistura canal a canal em sRGB: c + (alvo − c) × t, arredondado. Hex `#RRGGBB` maiúsculo. */
export function mix(hex: string, target: string, t: number): string {
  const to = channels(target);
  const out = channels(hex).map((c, i) => Math.round(c + (to[i]! - c) * t));
  return `#${out.map((c) => c.toString(16).padStart(2, '0')).join('')}`.toUpperCase();
}

export type AdminThemeVars = Record<
  | '--ff-primary'
  | '--ff-primary-hover'
  | '--ff-primary-pressed'
  | '--ff-primary-soft-strong'
  | '--ff-primary-soft'
  | '--ff-bg'
  | '--ff-font-display',
  string
>;

/** Só `primaryColor` e `font` valem no admin. Id fora da lista lança erro. */
export function adminThemeVars(tokens: Pick<ThemeTokens, 'primaryColor' | 'font'>): AdminThemeVars {
  const color = PRIMARY_COLORS.find((item) => item.id === tokens.primaryColor);
  if (!color) throw new Error(`Cor primária fora da lista: ${tokens.primaryColor}`);
  const font = FONTS.find((item) => item.id === tokens.font);
  if (!font) throw new Error(`Fonte fora da lista: ${tokens.font}`);
  const primary: string = color.hex;
  return {
    '--ff-primary': primary,
    '--ff-primary-hover': mix(primary, '#000000', 0.2),
    '--ff-primary-pressed': mix(primary, '#000000', 0.4),
    '--ff-primary-soft-strong': mix(primary, '#FFFFFF', 0.86),
    '--ff-primary-soft': mix(primary, '#FFFFFF', 0.92),
    '--ff-bg': mix(primary, '#FFFFFF', 0.96),
    '--ff-font-display': `'${font.label} Variable', 'DM Sans Variable', sans-serif`,
  };
}
