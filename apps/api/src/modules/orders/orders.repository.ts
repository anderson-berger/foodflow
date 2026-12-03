// SQL do pedido. Toda função recebe TenantTx e filtra por tenant_id, além do RLS (spec 000, 6.1).
import type { DB } from '@foodflow/db';
import { sql, type Insertable } from 'kysely';
import type { TenantTx } from '../../platform/db/with-tenant.js';

export type NewOrder = Omit<Insertable<DB['orders']>, 'tenantId'>;
export type NewOrderItem = Omit<Insertable<DB['orderItems']>, 'tenantId'>;

export const ordersRepo = {
  /** O número e o hash do token do pedido gravado com esta chave (P14). */
  findByIdempotencyKey(
    tx: TenantTx,
    key: string,
  ): Promise<{ number: number; trackingTokenHash: Buffer } | undefined> {
    return tx
      .selectFrom('orders')
      .select(['number', 'trackingTokenHash'])
      .where('tenantId', '=', tx.tenantId)
      .where('idempotencyKey', '=', key)
      .executeTakeFirst();
  },

  /** Decisão 106: o contador da unidade. Roda com a unidade já travada. */
  async nextNumber(tx: TenantTx, unitId: string): Promise<number> {
    const { rows } = await sql<{ lastNumber: number }>`
      insert into unit_order_counters (tenant_id, unit_id, last_number)
      values (${tx.tenantId}, ${unitId}, 1)
      on conflict (tenant_id, unit_id)
      do update set last_number = unit_order_counters.last_number + 1
      returning last_number as "lastNumber"
    `.execute(tx);
    return rows[0]!.lastNumber;
  },

  async insert(tx: TenantTx, order: NewOrder): Promise<void> {
    await tx
      .insertInto('orders')
      .values({ ...order, tenantId: tx.tenantId })
      .execute();
  },

  async insertItems(tx: TenantTx, items: NewOrderItem[]): Promise<void> {
    await tx
      .insertInto('orderItems')
      .values(items.map((item) => ({ ...item, tenantId: tx.tenantId })))
      .execute();
  },
};
