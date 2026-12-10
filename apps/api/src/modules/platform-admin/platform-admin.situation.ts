// A situação de um restaurante (spec 010, 4.5): calculada na hora, dentro do withTenant.
import type { TenantSituation } from '@foodflow/contracts';
import { ordersSituation } from '../orders/index.js';
import type { Clock } from '../../platform/clock.js';
import type { TenantTx } from '../../platform/db/with-tenant.js';
import {
  activeSupportOf,
  countFailures,
  monthStartIn,
  ownerAccessOf,
} from './platform-admin.repository.js';

const FAILURE_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

export async function tenantSituation(
  tx: TenantTx,
  tenant: { id: string; timeZone: string },
  clock: Clock,
): Promise<TenantSituation> {
  const now = clock.now();
  const monthStart = await monthStartIn(tx, now, tenant.timeZone);
  const orders = await ordersSituation(tx, { monthStart });
  return {
    lastOrderAt: orders.lastOrderAt?.toISOString() ?? null,
    ordersThisMonth: orders.ordersThisMonth,
    autoCancelledThisMonth: orders.autoCancelledThisMonth,
    failures7d: await countFailures(tx, tenant.id, new Date(now.getTime() - FAILURE_WINDOW_MS)),
    ownerAccess: await ownerAccessOf(tx, tenant.id),
    activeSupport: await activeSupportOf(tx, tenant.id),
  };
}
