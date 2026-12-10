// Ordem dos produtos (spec 013, 4.3 e decisão 167).
const collator = new Intl.Collator('pt-BR', { sensitivity: 'base', numeric: true });

/** Destaques primeiro, depois pelo nome no pt-BR. */
export function compareProducts(
  a: { featured: boolean; name: string },
  b: { featured: boolean; name: string },
): number {
  if (a.featured !== b.featured) return a.featured ? -1 : 1;
  return collator.compare(a.name, b.name);
}
