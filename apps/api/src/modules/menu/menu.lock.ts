// A trava das gravações do cardápio que dependem do que outra gravação mexe.
import { sql } from 'kysely';
import type { TenantTx } from '../../platform/db/with-tenant.js';

/**
 * Serializa, por tenant, as gravações que mexem em preço, em tamanho ativo, na grade de uma
 * categoria ou no nome de ingrediente. Sem a trava, duas delas poderiam passar juntas pelas
 * checagens (ex.: ativar um tamanho e criar uma faixa sem o preço dele). Chame no começo da
 * transação: o que for lido depois já enxerga o commit de quem tinha a trava.
 */
export async function lockMenu(tx: TenantTx): Promise<void> {
  const key = `menu-prices:${tx.tenantId}`;
  await sql`select pg_advisory_xact_lock(hashtextextended(${key}, 0))`.execute(tx);
}
