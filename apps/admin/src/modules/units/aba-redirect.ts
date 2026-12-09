// URLs antigas da unidade com aba (?aba=) levam à tela de Loja correspondente.
import type { RouteLocationNormalized, RouteLocationRaw } from 'vue-router';
import { useActiveUnitStore } from '../../stores/active-unit';

const ABA_TO_PATH: Record<string, string> = {
  horarios: '/loja/horarios',
  entrega: '/loja/entrega',
  pagamento: '/loja/pagamento',
};

/** Devolve o destino (e deixa a unidade ativa) ou true para seguir na tela da unidade. */
export function abaRedirect(
  to: Pick<RouteLocationNormalized, 'params' | 'query'>,
): RouteLocationRaw | true {
  const aba = Array.isArray(to.query.aba) ? to.query.aba[0] : to.query.aba;
  const path = aba ? ABA_TO_PATH[aba] : undefined;
  if (!path) return true;
  useActiveUnitStore().select(String(to.params.id));
  return { path, replace: true };
}
