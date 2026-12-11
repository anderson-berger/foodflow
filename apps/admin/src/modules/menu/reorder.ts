// Origem: modules/product-catalog/reorder.ts (que sai na tarefa 11).
// Ordenar com setas: a lista com o item trocado com o vizinho.

function swap<T>(list: readonly T[], a: number, b: number): T[] {
  const copy = [...list];
  if (a < 0 || b < 0 || a >= copy.length || b >= copy.length) return copy;
  [copy[a], copy[b]] = [copy[b]!, copy[a]!];
  return copy;
}

/** A lista com o item da posição `index` trocado com o vizinho de cima. No primeiro, a mesma lista. */
export const moveUp = <T>(list: readonly T[], index: number): T[] => swap(list, index, index - 1);

/** A lista com o item da posição `index` trocado com o vizinho de baixo. No último, a mesma lista. */
export const moveDown = <T>(list: readonly T[], index: number): T[] => swap(list, index, index + 1);
