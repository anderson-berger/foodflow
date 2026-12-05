// Aparência da loja: listas fechadas do tema e envio de imagem (spec 007).
import { z } from 'zod';
import { inputVersionOrNew } from './version.js';

// Os ids são gravados no banco: não mudam depois do merge. Os nomes podem mudar.
export const PRIMARY_COLORS = [
  { id: 'manjericao', label: 'Manjericão', hex: '#1E6B47' },
  { id: 'anil', label: 'Anil', hex: '#2C3D8D' },
  { id: 'vinho', label: 'Vinho', hex: '#8D303B' },
  { id: 'paprica-escura', label: 'Páprica escura', hex: '#A63A17' },
  { id: 'grafite', label: 'Grafite', hex: '#3B3834' },
  { id: 'petroleo', label: 'Petróleo', hex: '#1D5E6B' },
  { id: 'berinjela', label: 'Berinjela', hex: '#5E2D5F' },
  { id: 'oliva', label: 'Oliva', hex: '#4F5A1E' },
  { id: 'mostarda-escura', label: 'Mostarda escura', hex: '#7A5A10' },
] as const;

export const BACKGROUNDS = [
  { id: 'farinha', label: 'Farinha', hex: '#F6F3EE' },
  { id: 'neutro', label: 'Neutro', hex: '#F4F4F2' },
  { id: 'creme', label: 'Creme', hex: '#FAF5EF' },
] as const;

export const FONTS = [
  { id: 'bricolage-grotesque', label: 'Bricolage Grotesque' },
  { id: 'dm-sans', label: 'DM Sans' },
  { id: 'fraunces', label: 'Fraunces' },
  { id: 'nunito', label: 'Nunito' },
  { id: 'outfit', label: 'Outfit' },
  { id: 'lora', label: 'Lora' },
  { id: 'playfair-display', label: 'Playfair Display' },
] as const;

export const RADII = [
  { id: 'reto', label: 'Reto' },
  { id: 'suave', label: 'Suave' },
  { id: 'arredondado', label: 'Arredondado' },
] as const;

type Ids<T extends readonly { id: string }[]> = T[number]['id'];
export type PrimaryColorId = Ids<typeof PRIMARY_COLORS>;
export type BackgroundId = Ids<typeof BACKGROUNDS>;
export type FontId = Ids<typeof FONTS>;
export type RadiusId = Ids<typeof RADII>;

/** A tupla de ids de uma lista, para o z.enum. */
function ids<const T extends readonly { id: string }[]>(list: T) {
  return list.map((item) => item.id) as [Ids<T>, ...Ids<T>[]];
}

export const ThemeTokens = z.object({
  primaryColor: z.enum(ids(PRIMARY_COLORS)),
  background: z.enum(ids(BACKGROUNDS)),
  font: z.enum(ids(FONTS)),
  radius: z.enum(ids(RADII)),
});
export type ThemeTokens = z.infer<typeof ThemeTokens>;

/** O tema de quem nunca gravou aparência (spec 007, seção 5). */
export const DEFAULT_THEME: ThemeTokens = {
  primaryColor: 'manjericao',
  background: 'farinha',
  font: 'bricolage-grotesque',
  radius: 'arredondado',
};

export const Appearance = z.object({
  theme: ThemeTokens,
  logoUrl: z.string().nullable(),
  coverUrl: z.string().nullable(),
  version: z.number().int().min(0),
});
export type Appearance = z.infer<typeof Appearance>;

/** O que a loja recebe: sem o version (spec 007, seção 7). */
export const PublicAppearance = Appearance.omit({ version: true });
export type PublicAppearance = z.infer<typeof PublicAppearance>;

export const PutThemeInput = ThemeTokens.extend({ version: inputVersionOrNew });
export type PutThemeInput = z.infer<typeof PutThemeInput>;

// Envio por URL assinada (decisão 117)
export const IMAGE_CONTENT_TYPES = ['image/webp', 'image/jpeg'] as const;
export const IMAGE_MAX_BYTES = 1_048_576;
export const IMAGE_SIZES = {
  logo: { width: 512, height: 512 },
  cover: { width: 1600, height: 600 },
  photo: { width: 800, height: 800 },
} as const;
export type ImageKind = keyof typeof IMAGE_SIZES;

export const ImageUploadRequest = z.object({ contentType: z.enum(IMAGE_CONTENT_TYPES) });
export type ImageUploadRequest = z.infer<typeof ImageUploadRequest>;

export const ImageUploadTicket = z.object({
  key: z.string(),
  url: z.string(),
  fields: z.record(z.string(), z.string()),
});
export type ImageUploadTicket = z.infer<typeof ImageUploadTicket>;

export const ConfirmImageInput = z.object({ key: z.string().min(1).max(200) });
export type ConfirmImageInput = z.infer<typeof ConfirmImageInput>;
