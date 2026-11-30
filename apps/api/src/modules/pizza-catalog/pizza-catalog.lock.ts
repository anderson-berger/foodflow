// A trava das gravações do catálogo que dependem do que outra gravação mexe.
import type { TenantTx } from '../../platform/db/with-tenant.js';
import { lockTenantCatalog } from './pizza-catalog.repository.js';

/**
 * Serializa, por tenant, as gravações que mexem em preço, em tamanho ativo ou no que um
 * grupo consegue atender. Sem a trava, duas delas poderiam passar juntas pelas checagens
 * (ex.: ativar um tamanho e criar uma faixa sem o preço dele). Chame no começo da
 * transação: o que for lido depois já enxerga o commit de quem tinha a trava.
 */
export function lockCatalog(tx: TenantTx): Promise<void> {
  return lockTenantCatalog(tx);
}
