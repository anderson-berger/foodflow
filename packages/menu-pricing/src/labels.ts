// Rótulos das partes (spec 001, seção 5.3; spec 013, 4.6).

export function fractionLabel(k: number): string {
  return k === 1 ? 'Inteira' : `1/${k}`;
}

function gcd(a: number, b: number): number {
  return b === 0 ? a : gcd(b, a % b);
}

export interface PartShare {
  productId: string;
  productName: string;
  /** A soma das partes do produto, simplificada: "2/3". Com um produto só, "Inteira". */
  share: string;
}

/** Recebe as partes já ordenadas por posição. Devolve um item por produto. */
export function partShares(
  parts: readonly { productId: string; productName: string }[],
): PartShare[] {
  const k = parts.length;

  // O Map guarda a ordem de inserção: a da menor posição de cada produto.
  const products = new Map<string, { name: string; count: number }>();
  for (const { productId, productName } of parts) {
    const count = (products.get(productId)?.count ?? 0) + 1;
    products.set(productId, { name: productName, count });
  }

  return [...products].map(([productId, { name, count }]) => {
    const divisor = gcd(count, k);
    return {
      productId,
      productName: name,
      share: count === k ? fractionLabel(1) : `${count / divisor}/${k / divisor}`,
    };
  });
}

/** Recebe as partes já ordenadas por posição. */
export function summary(parts: readonly { productId: string; productName: string }[]): string {
  const shares = partShares(parts);
  // Um produto só, mesmo repetido em várias partes, é o item inteiro.
  if (shares.length === 1) return `${shares[0]!.productName} (inteira)`;
  return shares.map(({ share, productName }) => `${share} ${productName}`).join(' · ');
}
