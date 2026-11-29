// Tenant do evento, numa transação já aberta pelo worker (spec 000, 6.2).
// Importável só por platform/outbox/*.
import type { DB } from '@foodflow/db';
import { sql, type Transaction } from 'kysely';
import type { TenantTx } from '../db/with-tenant.js';

export async function bindTenant(trx: Transaction<DB>, tenantId: string): Promise<TenantTx> {
  await sql`select set_config('app.tenant_id', ${tenantId}, true),
                   set_config('app.account_id', '', true)`.execute(trx);
  return Object.assign(trx, { tenantId }) as TenantTx;
}
