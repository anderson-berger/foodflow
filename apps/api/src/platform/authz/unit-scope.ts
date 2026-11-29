// Escopo de unidade (spec 000, seção 8). Unidade fora do escopo é tratada como inexistente:
// quem chama responde 404, nunca 403.
import type { AuthContext } from '../http/context.js';

type Scoped = Pick<AuthContext, 'unitScope'>;

export function inUnitScope({ unitScope }: Scoped, unitId: string): boolean {
  return unitScope === 'all' || unitScope.includes(unitId);
}

/** Para listas já carregadas. Numa consulta, prefira filtrar no próprio SQL. */
export function filterByUnitScope<T>(
  ctx: Scoped,
  items: readonly T[],
  unitIdOf: (item: T) => string,
): T[] {
  return items.filter((item) => inUnitScope(ctx, unitIdOf(item)));
}
