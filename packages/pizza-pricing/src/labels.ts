// Rótulos das frações (spec 001, seção 5.3).

export function fractionLabel(k: number): string {
  return k === 1 ? 'Inteira' : `1/${k}`;
}

function gcd(a: number, b: number): number {
  return b === 0 ? a : gcd(b, a % b);
}

/** Recebe as frações já ordenadas por posição. */
export function summary(fractions: readonly { flavorId: string; flavorName: string }[]): string {
  const k = fractions.length;

  // O Map guarda a ordem de inserção: a da menor posição de cada sabor.
  const flavors = new Map<string, { name: string; count: number }>();
  for (const { flavorId, flavorName } of fractions) {
    const count = (flavors.get(flavorId)?.count ?? 0) + 1;
    flavors.set(flavorId, { name: flavorName, count });
  }

  // Um sabor só, mesmo repetido em várias frações, é a pizza inteira.
  if (flavors.size === 1) return `${fractions[0]!.flavorName} (inteira)`;

  return [...flavors.values()]
    .map(({ name, count }) => {
      const divisor = gcd(count, k);
      return `${count / divisor}/${k / divisor} ${name}`;
    })
    .join(' · ');
}
