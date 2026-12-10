// Leitura do que é do tenant (RLS): o dono do restaurante. Recebe a TenantTx.
import { sql } from 'kysely';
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

/** O início do mês corrente no fuso do tenant, como instante (virada de mês local). */
export async function monthStartIn(tx: TenantTx, now: Date, timeZone: string): Promise<Date> {
  const { start } = await tx
    .selectNoFrom(
      sql<Date>`date_trunc('month', ${now.toISOString()}::timestamptz at time zone ${timeZone}::text) at time zone ${timeZone}::text`.as(
        'start',
      ),
    )
    .executeTakeFirstOrThrow();
  return start;
}

/** Eventos do outbox (tabela global) do tenant que falharam desde `since`. */
export async function countFailures(tx: TenantTx, tenantId: string, since: Date): Promise<number> {
  const row = await tx
    .selectFrom('outboxEvents')
    .select((eb) => eb.fn.countAll<string>().as('total'))
    .where('tenantId', '=', tenantId)
    .where('occurredAt', '>=', since)
    .where((eb) => eb.or([eb('status', '=', 'dead'), eb('attempts', '>', 0)]))
    .executeTakeFirstOrThrow();
  return Number(row.total);
}

/** `pending`: a conta do dono ainda não tem senha. Sem dono, `active`. */
export async function ownerAccessOf(tx: TenantTx, tenantId: string): Promise<'pending' | 'active'> {
  const row = await tx
    .selectFrom('tenantMemberships')
    .innerJoin('accounts', 'accounts.id', 'tenantMemberships.accountId')
    .select('accounts.passwordHash')
    .where('tenantMemberships.tenantId', '=', tenantId)
    .where('tenantMemberships.role', '=', 'owner')
    .where('tenantMemberships.status', '=', 'active')
    .orderBy('tenantMemberships.createdAt')
    .orderBy('tenantMemberships.id')
    .executeTakeFirst();
  return row && row.passwordHash === null ? 'pending' : 'active';
}

/** Operadores com a membership `support` ativa, pelo nome. */
export function activeSupportOf(
  tx: TenantTx,
  tenantId: string,
): Promise<{ accountId: string; name: string }[]> {
  return tx
    .selectFrom('tenantMemberships')
    .innerJoin('accounts', 'accounts.id', 'tenantMemberships.accountId')
    .select(['accounts.id as accountId', 'accounts.name'])
    .where('tenantMemberships.tenantId', '=', tenantId)
    .where('tenantMemberships.role', '=', 'support')
    .where('tenantMemberships.status', '=', 'active')
    .orderBy('accounts.name')
    .orderBy('accounts.id')
    .execute();
}

export interface SupportMembership {
  id: string;
  role: string;
  status: string;
}

/** A membership da conta no tenant, em qualquer status (há uma só por conta e tenant). */
export async function findMembership(
  tx: TenantTx,
  tenantId: string,
  accountId: string,
): Promise<SupportMembership | undefined> {
  return tx
    .selectFrom('tenantMemberships')
    .select(['id', 'role', 'status'])
    .where('tenantId', '=', tenantId)
    .where('accountId', '=', accountId)
    .executeTakeFirst();
}

/** Liga o vínculo de suporte; devolve false se já estava ligado. */
export async function activateSupport(tx: TenantTx, membershipId: string): Promise<boolean> {
  const res = await tx
    .updateTable('tenantMemberships')
    .set({ status: 'active', updatedAt: new Date() })
    .where('tenantId', '=', tx.tenantId)
    .where('id', '=', membershipId)
    .where('role', '=', 'support')
    .where('status', '=', 'disabled')
    .executeTakeFirst();
  return res.numUpdatedRows > 0n;
}

/** Desliga o vínculo de suporte ativo; devolve false se não havia. */
export async function disableSupport(
  tx: TenantTx,
  tenantId: string,
  accountId: string,
): Promise<boolean> {
  const res = await tx
    .updateTable('tenantMemberships')
    .set({ status: 'disabled', updatedAt: new Date() })
    .where('tenantId', '=', tenantId)
    .where('accountId', '=', accountId)
    .where('role', '=', 'support')
    .where('status', '=', 'active')
    .executeTakeFirst();
  return res.numUpdatedRows > 0n;
}
