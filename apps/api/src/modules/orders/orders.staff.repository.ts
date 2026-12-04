// SQL do painel de pedidos. Toda função recebe TenantTx e filtra por tenant_id, além do RLS.
import type { DB } from '@foodflow/db';
import { sql, type Selectable, type Updateable } from 'kysely';
import type { TenantTx } from '../../platform/db/with-tenant.js';

export type StaffOrderRow = Selectable<DB['orders']>;
export type StaffOrderItemRow = Selectable<DB['orderItems']>;
export type OrderChanges = Omit<Updateable<DB['orders']>, 'tenantId' | 'id'>;

/** Pedido aberto, ou encerrado há menos de 12 h (decisão 108). */
const RECENT = sql<boolean>`(status not in ('completed', 'rejected', 'cancelled') or finished_at > now() - interval '12 hours')`;

export const ordersStaffRepo = {
  async unitExists(tx: TenantTx, unitId: string): Promise<boolean> {
    const row = await tx
      .selectFrom('units')
      .select('id')
      .where('tenantId', '=', tx.tenantId)
      .where('id', '=', unitId)
      .executeTakeFirst();
    return row !== undefined;
  },

  /** O nome e o telefone da unidade, que o StaffOrder repete. */
  unitInfo(
    tx: TenantTx,
    unitId: string,
  ): Promise<{ name: string; phone: string | null } | undefined> {
    return tx
      .selectFrom('units')
      .select(['name', 'phone'])
      .where('tenantId', '=', tx.tenantId)
      .where('id', '=', unitId)
      .executeTakeFirst();
  },

  /** O relógio do cursor é o do banco (decisão 108). */
  async dbNow(tx: TenantTx): Promise<Date> {
    const { rows } = await sql<{ now: Date }>`select now() as now`.execute(tx);
    return rows[0]!.now;
  },

  /** Sem `updatedSince`: abertos e encerrados nas últimas 12 h. Com ele: sobreposição de 30 s. */
  list(tx: TenantTx, unitId: string, updatedSince: Date | undefined): Promise<StaffOrderRow[]> {
    return tx
      .selectFrom('orders')
      .selectAll()
      .where('tenantId', '=', tx.tenantId)
      .where('unitId', '=', unitId)
      .where(
        updatedSince
          ? sql<boolean>`updated_at > ${updatedSince}::timestamptz - interval '30 seconds'`
          : RECENT,
      )
      .orderBy('createdAt')
      .orderBy('number')
      .execute();
  },

  /** Os itens de todos os pedidos numa consulta só. */
  listItems(tx: TenantTx, orderIds: string[]): Promise<StaffOrderItemRow[]> {
    if (orderIds.length === 0) return Promise.resolve([]);
    return tx
      .selectFrom('orderItems')
      .selectAll()
      .where('tenantId', '=', tx.tenantId)
      .where('orderId', 'in', orderIds)
      .orderBy('orderId')
      .orderBy('position')
      .execute();
  },

  findById(tx: TenantTx, id: string): Promise<StaffOrderRow | undefined> {
    return tx
      .selectFrom('orders')
      .selectAll()
      .where('tenantId', '=', tx.tenantId)
      .where('id', '=', id)
      .executeTakeFirst();
  },

  /** Trava o pedido até o fim da transação. */
  findForUpdate(tx: TenantTx, id: string): Promise<StaffOrderRow | undefined> {
    return tx
      .selectFrom('orders')
      .selectAll()
      .where('tenantId', '=', tx.tenantId)
      .where('id', '=', id)
      .forUpdate()
      .executeTakeFirst();
  },

  /** Com o pedido já travado e o `version` conferido: sobe o `version` e o `updated_at`. */
  async update(tx: TenantTx, id: string, version: number, changes: OrderChanges): Promise<void> {
    await tx
      .updateTable('orders')
      .set({ ...changes, version: version + 1, updatedAt: sql<Date>`now()` })
      .where('tenantId', '=', tx.tenantId)
      .where('id', '=', id)
      .execute();
  },
};
