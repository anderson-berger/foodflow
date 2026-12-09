// Leitura do que é do tenant (RLS): o dono do restaurante. Recebe a TenantTx.
import type { TenantTx } from '../../platform/db/with-tenant.js';

/** A membership `owner` ativa mais antiga, com o nome e o e-mail da conta. */
export async function findOwner(
  tx: TenantTx,
  tenantId: string,
): Promise<{ accountId: string; name: string; email: string } | null> {
  const row = await tx
    .selectFrom('tenantMemberships')
    .innerJoin('accounts', 'accounts.id', 'tenantMemberships.accountId')
    .select(['accounts.id as accountId', 'accounts.name', 'accounts.email'])
    .where('tenantMemberships.tenantId', '=', tenantId)
    .where('tenantMemberships.role', '=', 'owner')
    .where('tenantMemberships.status', '=', 'active')
    .orderBy('tenantMemberships.createdAt')
    .orderBy('tenantMemberships.id')
    .executeTakeFirst();
  return row ?? null;
}
