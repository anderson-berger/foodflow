// Rótulos das frações (spec 001, seção 5.3).

export function fractionLabel(k: number): string {
  return k === 1 ? 'Inteira' : `1/${k}`;
}

function gcd(a: number, b: number): number {
  return b === 0 ? a : gcd(b, a % b);
}

export interface FlavorShare {
  flavorId: string;
  flavorName: string;
  /** A soma das frações do sabor, simplificada: "2/3". Com um sabor só, "Inteira". */
  share: string;
}

/** Recebe as frações já ordenadas por posição. Devolve um item por sabor. */
export function flavorShares(
  fractions: readonly { flavorId: string; flavorName: string }[],
): FlavorShare[] {
  const k = fractions.length;

  // O Map guarda a ordem de inserção: a da menor posição de cada sabor.
  const flavors = new Map<string, { name: string; count: number }>();
  for (const { flavorId, flavorName } of fractions) {
    const count = (flavors.get(flavorId)?.count ?? 0) + 1;
    flavors.set(flavorId, { name: flavorName, count });
  }

  return [...flavors].map(([flavorId, { name, count }]) => {
    const divisor = gcd(count, k);
    return {
      flavorId,
      flavorName: name,
      share: count === k ? fractionLabel(1) : `${count / divisor}/${k / divisor}`,
    };
  });
}

/** Recebe as frações já ordenadas por posição. */
export function summary(fractions: readonly { flavorId: string; flavorName: string }[]): string {
  const shares = flavorShares(fractions);
  // Um sabor só, mesmo repetido em várias frações, é a pizza inteira.
  if (shares.length === 1) return `${shares[0]!.flavorName} (inteira)`;
  return shares.map(({ share, flavorName }) => `${share} ${flavorName}`).join(' · ');
}
