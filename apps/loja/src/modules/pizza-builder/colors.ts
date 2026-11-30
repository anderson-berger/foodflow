import type { PublicPizzaCatalog } from '@foodflow/contracts';

const FALLBACK_COLORS = 8;

/**
 * A cor do sabor para `style` ou `fill`. Sem cor no cadastro, uma da paleta de reserva,
 * pela posição do sabor em catalog.flavors (decisão 63).
 */
export function flavorColor(
  flavor: Pick<PublicPizzaCatalog['flavors'][number], 'color'>,
  index: number,
): string {
  return flavor.color ?? `var(--ff-flavor-fallback-${(index % FALLBACK_COLORS) + 1})`;
}
