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
