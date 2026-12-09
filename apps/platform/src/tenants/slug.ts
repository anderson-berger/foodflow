// Sugestão e conferência do slug, que vira o endereço da loja (spec 010, seção 8).
import { SLUG_RESERVED_ISSUE, TenantSlug } from '@foodflow/contracts';

export const SLUG_MAX_LENGTH = 40;

/** "Pizzaria do Zé!" → "pizzaria-do-ze". Minúsculas, sem acento, só [a-z0-9-], até 40. */
export function suggestSlug(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+/, '')
    .slice(0, SLUG_MAX_LENGTH)
    .replace(/-+$/, '');
}

export type SlugIssue = 'empty' | 'invalid' | 'reserved';

export function slugIssue(slug: string): SlugIssue | null {
  if (slug === '') return 'empty';
  const parsed = TenantSlug.safeParse(slug);
  if (parsed.success) return null;
  return parsed.error.issues.some((issue) => issue.message === SLUG_RESERVED_ISSUE)
    ? 'reserved'
    : 'invalid';
}

export const SLUG_MESSAGES: Record<SlugIssue, string> = {
  empty: 'Informe o endereço.',
  invalid: 'Use de 3 a 40 letras minúsculas, números e hífen, sem hífen nas pontas.',
  reserved: 'Este endereço é reservado. Escolha outro.',
};
