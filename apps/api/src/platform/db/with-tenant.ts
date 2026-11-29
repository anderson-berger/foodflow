// Escopo de tenant (spec 000, 6.1). Todo repositório de tabela de tenant recebe um TenantTx.
import type { DB } from '@foodflow/db';
import { sql, type Transaction } from 'kysely';
import { markRequestPending, txHasOutboxEvents } from '../outbox/trigger.js';
import { getDb } from './kysely.js';

declare const brand: unique symbol;

export type TenantTx = Transaction<DB> & { readonly [brand]: true; readonly tenantId: string };

export interface TenantScope {
  tenantId: string;
  accountId: string | null;
}

/**
 * Dentro de `fn`, só consulte pelo `tx`: o db cru, um repositório global ou outro
 * withTenant/withAccount esperam a única conexão do pool e terminam em timeout.
 */
export async function withTenant<T>(
  scope: TenantScope,
  fn: (tx: TenantTx) => Promise<T>,
): Promise<T> {
  let tenantTx: TenantTx | undefined;
  const result = await getDb()
    .transaction()
    .execute(async (trx) => {
      // O terceiro argumento `true` equivale a SET LOCAL: vale só até o fim da transação.
      await sql`select set_config('app.tenant_id', ${scope.tenantId}, true),
                       set_config('app.account_id', ${scope.accountId ?? ''}, true)`.execute(trx);
      tenantTx = Object.assign(trx, { tenantId: scope.tenantId }) as TenantTx;
      return fn(tenantTx);
    });
  // Só chega aqui depois do COMMIT. Uma transação que falhou lança exceção antes desta linha.
  if (tenantTx && txHasOutboxEvents(tenantTx)) markRequestPending();
  return result;
}
