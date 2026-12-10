// Leituras de tenant_memberships que servem ao login e ao contexto de tenant.
import type { MembershipSummary, Role } from '@foodflow/contracts';
import type { AccountTx } from '../db/with-account.js';
import type { TenantTx } from '../db/with-tenant.js';
import { withAccount } from '../db/with-account.js';

export const membershipsRepo = {
  /** Só memberships ativas em empresas ativas. */
  async listByAccount(tx: AccountTx): Promise<MembershipSummary[]> {
    const rows = await tx
      .selectFrom('tenantMemberships')
      // tenants é global, mas a consulta usa o próprio tx (spec 000, 6.1).
      .innerJoin('tenants', 'tenants.id', 'tenantMemberships.tenantId')
      .select([
        'tenantMemberships.tenantId',
        'tenants.name as tenantName',
        'tenantMemberships.role',
      ])
      .where('tenantMemberships.accountId', '=', tx.accountId)
      .where('tenantMemberships.status', '=', 'active')
      .where('tenants.status', '=', 'active')
      .orderBy('tenants.name')
      .execute();
    // O check da coluna garante que o valor é um Role.
    return rows.map((row) => ({ ...row, role: row.role as Role }));
  },

  /** Restaurantes com vínculo `support` ativo da conta, inclusive os suspensos. */
  listActiveSupportTenantIds(accountId: string): Promise<string[]> {
    return withAccount(accountId, async (tx) => {
      const rows = await tx
        .selectFrom('tenantMemberships')
        .select('tenantId')
        .where('accountId', '=', accountId)
        .where('role', '=', 'support')
        .where('status', '=', 'active')
        .orderBy('tenantId')
        .execute();
      return rows.map((row) => row.tenantId);
    });
  },

  /** Há membership ativa em empresa suspensa (o login mostra "conta suspensa"). */
  async hasActiveInSuspended(tx: AccountTx): Promise<boolean> {
    const row = await tx
      .selectFrom('tenantMemberships')
      .innerJoin('tenants', 'tenants.id', 'tenantMemberships.tenantId')
      .select('tenantMemberships.id')
      .where('tenantMemberships.accountId', '=', tx.accountId)
      .where('tenantMemberships.status', '=', 'active')
      .where('tenants.status', '=', 'suspended')
      .limit(1)
      .executeTakeFirst();
    return row !== undefined;
  },

  async findActive(tx: TenantTx, accountId: string) {
    const row = await tx
      .selectFrom('tenantMemberships')
      .select(['id', 'role'])
      .where('tenantId', '=', tx.tenantId)
      .where('accountId', '=', accountId)
      .where('status', '=', 'active')
      .executeTakeFirst();
    return row && { id: row.id, role: row.role as Role };
  },

  async listUnitIds(tx: TenantTx, membershipId: string): Promise<string[]> {
    const rows = await tx
      .selectFrom('membershipUnits')
      .select('unitId')
      .where('tenantId', '=', tx.tenantId)
      .where('membershipId', '=', membershipId)
      .orderBy('unitId')
      .execute();
    return rows.map((row) => row.unitId);
  },
};
