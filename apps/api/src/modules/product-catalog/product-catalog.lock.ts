// A trava das gravações do catálogo de produtos que dependem do que outra gravação mexe.
import type { TenantTx } from '../../platform/db/with-tenant.js';
import { lockProductCatalogRows } from './product-catalog.repository.js';

/**
 * Serializa, por tenant, as gravações que criam (limite, D11), que ativam ou desativam
 * produto e variação (D2), que mudam o mínimo ou o ativo de grupo e o ativo de opção (D5),
 * que trocam a ligação produto–grupo e que reordenam (D10). Chame no começo da transação: o que for
 * lido depois já enxerga o commit de quem tinha a trava.
 */
export function lockProductCatalog(tx: TenantTx): Promise<void> {
  return lockProductCatalogRows(tx);
}
