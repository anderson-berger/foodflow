import type { PublicMenu } from '@foodflow/contracts';

const FALLBACK_COLORS = 8;

/**
 * A cor do produto no desenho em fatias. Sem cor no cadastro, uma da paleta de reserva,
 * pela posição do produto entre os da mesma grade, na ordem do cardápio (decisão 63).
 */
export function partColor(menu: PublicMenu, gridId: string, productId: string): string {
  const products = menu.categories
    .filter((category) => category.gridId === gridId)
    .flatMap((category) => category.products);
  const index = products.findIndex((product) => product.id === productId);
  const color = products[index]?.color;
  return color ?? `var(--ff-flavor-fallback-${(Math.max(index, 0) % FALLBACK_COLORS) + 1})`;
}
