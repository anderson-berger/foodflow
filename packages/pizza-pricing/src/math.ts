/** a / b arredondado para o inteiro mais próximo, com a metade para cima. Só para a >= 0 e b > 0. */
export function divHalfUp(a: number, b: number): number {
  return Math.floor((2 * a + b) / (2 * b));
}
