// Os 4 tokens do restaurante viram variáveis CSS (spec 003, 6.2). Função pura.
import { BACKGROUNDS, FONTS, PRIMARY_COLORS, type ThemeTokens } from '@foodflow/contracts';
import { mix } from './color.js';

/** As cores de sistema que a deriveTheme precisa para o teste de contraste (spec 003, 6.1). */
export const THEME_SYSTEM_COLORS = { surface: '#FFFFFF', ink: '#1C1A17' } as const;

// xs (selo), md (botão, campo), lg (card), xl (sheet), pill (chip), em px.
const RADIUS_PX = {
  reto: [2, 4, 4, 8, 4],
  suave: [4, 8, 12, 16, 999],
  arredondado: [6, 12, 16, 24, 999],
} as const;

function find<T extends { id: string }>(list: readonly T[], id: string, what: string): T {
  const found = list.find((item) => item.id === id);
  if (!found) throw new Error(`${what} fora da lista: ${id}`);
  return found;
}

export function deriveTheme(tokens: ThemeTokens): Record<`--ff-${string}`, string> {
  const primary = find(PRIMARY_COLORS, tokens.primaryColor, 'Cor primária').hex;
  const background = find(BACKGROUNDS, tokens.background, 'Fundo').hex;
  const font = find(FONTS, tokens.font, 'Fonte').label;
  const radius = RADIUS_PX[tokens.radius];
  if (!radius) throw new Error(`Raio fora da lista: ${tokens.radius}`);
  const [xs, md, lg, xl, pill] = radius;
  return {
    '--ff-primary': primary,
    '--ff-primary-hover': mix(primary, '#000000', 0.2),
    '--ff-primary-pressed': mix(primary, '#000000', 0.4),
    '--ff-primary-soft': mix(primary, '#FFFFFF', 0.88),
    '--ff-on-primary': '#FFFFFF',
    '--ff-background': background,
    '--ff-font-display': `'${font} Variable', system-ui, sans-serif`,
    '--ff-radius-xs': `${xs}px`,
    '--ff-radius-md': `${md}px`,
    '--ff-radius-lg': `${lg}px`,
    '--ff-radius-xl': `${xl}px`,
    '--ff-radius-pill': `${pill}px`,
  };
}
