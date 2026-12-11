// Veio de modules/pizza-builder/geometry.ts (cardápio antigo, removido na spec 013).
const round = (value: number) => Math.round(value * 100) / 100;

/**
 * O `d` do setor `index` de `k` iguais, num círculo de centro (center, center). O primeiro
 * começa às 12 h, e eles seguem no sentido horário.
 */
export function sectorPath(index: number, k: number, radius: number, center: number): string {
  const point = (slot: number) => {
    const angle = (2 * Math.PI * slot) / k;
    return `${round(center + radius * Math.sin(angle))} ${round(center - radius * Math.cos(angle))}`;
  };
  const arcTo = (end: string) => `A ${radius} ${radius} 0 0 1 ${end}`;

  // Um arco só não fecha um círculo: com um sabor, são duas metades.
  if (k === 1) {
    const top = point(0);
    const bottom = `${center} ${round(center + radius)}`;
    return `M ${top} ${arcTo(bottom)} ${arcTo(top)} Z`;
  }

  return `M ${center} ${center} L ${point(index)} ${arcTo(point(index + 1))} Z`;
}
