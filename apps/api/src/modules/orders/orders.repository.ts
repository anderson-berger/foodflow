// SQL do pedido. Toda função recebe TenantTx e filtra por tenant_id, além do RLS (spec 000, 6.1).
import type { DB } from '@foodflow/db';
import { sql, type Insertable } from 'kysely';
import type { TenantTx } from '../../platform/db/with-tenant.js';

export type NewOrder = Omit<Insertable<DB['orders']>, 'tenantId'>;
export type NewOrderItem = Omit<Insertable<DB['orderItems']>, 'tenantId'>;

export interface PublicOrderRow {
  id: string;
  number: number;
  status: string;
  paymentStatus: string;
  fulfillment: string;
  neighborhoodName: string | null;
  subtotalCents: number;
  deliveryFeeCents: number;
  couponCode: string | null;
  discountCents: number;
  totalCents: number;
  paymentMethod: string;
  changeForCents: number | null;
  pixPayload: string | null;
  minutesMin: number;
  minutesMax: number;
  statusReason: string | null;
  createdAt: Date;
  acceptedAt: Date | null;
  unitName: string;
  unitPhone: string | null;
}

export interface PublicItemRow {
  name: string;
  sizeName: string | null;
  quantity: number;
  totalCents: number;
}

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

  /** O pedido pelo hash do token (comparado no banco, pelo índice único) e a unidade dele. */
  findPublicByTokenHash(tx: TenantTx, hash: Buffer): Promise<PublicOrderRow | undefined> {
    return tx
      .selectFrom('orders')
      .innerJoin('units', (join) =>
        join
          .onRef('units.id', '=', 'orders.unitId')
          .onRef('units.tenantId', '=', 'orders.tenantId'),
      )
      .select([
        'orders.id',
        'orders.number',
        'orders.status',
        'orders.paymentStatus',
        'orders.fulfillment',
        'orders.neighborhoodName',
        'orders.subtotalCents',
        'orders.deliveryFeeCents',
        'orders.couponCode',
        'orders.discountCents',
        'orders.totalCents',
        'orders.paymentMethod',
        'orders.changeForCents',
        'orders.pixPayload',
        'orders.minutesMin',
        'orders.minutesMax',
        'orders.statusReason',
        'orders.createdAt',
        'orders.acceptedAt',
        'units.name as unitName',
        'units.phone as unitPhone',
      ])
      .where('orders.tenantId', '=', tx.tenantId)
      .where('orders.trackingTokenHash', '=', hash)
      .executeTakeFirst();
  },

  /** Os itens do pedido, na ordem em que foram pedidos. */
  listPublicItems(tx: TenantTx, orderId: string): Promise<PublicItemRow[]> {
    return tx
      .selectFrom('orderItems')
      .select(['name', 'sizeName', 'quantity', 'totalCents'])
      .where('tenantId', '=', tx.tenantId)
      .where('orderId', '=', orderId)
      .orderBy('position')
      .execute();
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
