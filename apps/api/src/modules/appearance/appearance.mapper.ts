// Linha do banco para o contrato. O banco guarda a chave; a URL sai de imageUrl (spec 007, seção 5).
import { Appearance, DEFAULT_THEME, ThemeTokens, type PublicAppearance } from '@foodflow/contracts';
import { imageUrl } from '../../platform/images/index.js';
import type { AppearanceRow } from './appearance.repository.js';

/** Sem linha: o tema padrão, sem logo e sem capa, version 0 (V6). */
export function toAppearance(row: AppearanceRow | undefined): Appearance {
  if (!row) return { theme: { ...DEFAULT_THEME }, logoUrl: null, coverUrl: null, version: 0 };
  return {
    theme: ThemeTokens.parse({
      primaryColor: row.primaryColor,
      background: row.background,
      font: row.font,
      radius: row.radius,
    }),
    logoUrl: row.logoKey === null ? null : imageUrl(row.logoKey),
    coverUrl: row.coverKey === null ? null : imageUrl(row.coverKey),
    version: row.version,
  };
}

export function toPublicAppearance(row: AppearanceRow | undefined): PublicAppearance {
  const { theme, logoUrl, coverUrl } = toAppearance(row);
  return { theme, logoUrl, coverUrl };
}
