// Números de pedido para a situação do restaurante na plataforma (spec 010, 4.5).
import type { TenantTx } from '../../platform/db/with-tenant.js';

export interface OrdersSituation {
  lastOrderAt: Date | null;
  ordersThisMonth: number;
  autoCancelledThisMonth: number;
}

/** `monthStart`: o início do mês no fuso do tenant; quem chama é quem sabe o fuso. */
export async function ordersSituation(
  tx: TenantTx,
  { monthStart }: { monthStart: Date },
): Promise<OrdersSituation> {
  const row = await tx
    .selectFrom('orders')
    .select((eb) => [
      eb.fn.max('createdAt').as('lastOrderAt'),
      eb.fn.countAll<string>().filterWhere('createdAt', '>=', monthStart).as('ordersThisMonth'),
      eb.fn
        .countAll<string>()
        .filterWhere('createdAt', '>=', monthStart)
        .filterWhere('autoCancelled', '=', true)
        .as('autoCancelledThisMonth'),
    ])
    .where('tenantId', '=', tx.tenantId)
    .executeTakeFirstOrThrow();
  return {
    lastOrderAt: row.lastOrderAt,
    ordersThisMonth: Number(row.ordersThisMonth),
    autoCancelledThisMonth: Number(row.autoCancelledThisMonth),
  };
}
