// SQL dos cupons. Toda função recebe TenantTx.
import type { CouponRule } from '@foodflow/contracts';
import type { DB } from '@foodflow/db';
import { sql, type Selectable } from 'kysely';
import type { TenantTx } from '../../platform/db/with-tenant.js';
import type { CouponFields } from './coupons.mapper.js';

export type CouponRow = Selectable<DB['coupons']>;

/** A regra vira as colunas: a que não é da regra fica nula (coupons_rule_check). */
function ruleColumns(rule: CouponRule) {
  return rule.kind === 'percent'
    ? {
        kind: 'percent',
        percent: rule.percent,
        amountCents: null,
        minOrderCents: rule.minOrderCents,
      }
    : {
        kind: 'fixed',
        percent: null,
        amountCents: rule.amountCents,
        minOrderCents: rule.minOrderCents,
      };
}

function columns({ rule, ...rest }: CouponFields) {
  return { ...rest, ...ruleColumns(rule) };
}

/** Os não arquivados, do mais novo para o mais velho. */
export function listActive(tx: TenantTx): Promise<CouponRow[]> {
  return tx
    .selectFrom('coupons')
    .selectAll()
    .where('tenantId', '=', tx.tenantId)
    .where('archivedAt', 'is', null)
    .orderBy('createdAt', 'desc')
    .orderBy('id')
    .execute();
}

/** Trava a linha. Arquivado conta como inexistente. */
export function findForUpdate(tx: TenantTx, id: string): Promise<CouponRow | undefined> {
  return tx
    .selectFrom('coupons')
    .selectAll()
    .where('tenantId', '=', tx.tenantId)
    .where('id', '=', id)
    .where('archivedAt', 'is', null)
    .forUpdate()
    .executeTakeFirst();
}

/** Decisão 136 e C6: o pedido que conta é o que não foi recusado nem cancelado. */
const NOT_COUNTED = ['rejected', 'cancelled'] as const;

/** O cupom com esse código, não arquivado e ativo. Com `lock`, trava a linha (decisão 136). */
export function findByCode(
  tx: TenantTx,
  code: string,
  { lock }: { lock: boolean },
): Promise<CouponRow | undefined> {
  const query = tx
    .selectFrom('coupons')
    .selectAll()
    .where('tenantId', '=', tx.tenantId)
    .where('code', '=', code)
    .where('archivedAt', 'is', null)
    .where('active', '=', true);
  return (lock ? query.forUpdate() : query).executeTakeFirst();
}

/** O divulgado e ativo (decisão 142). O índice garante no máximo um. */
export function findFeatured(tx: TenantTx): Promise<CouponRow | undefined> {
  return tx
    .selectFrom('coupons')
    .selectAll()
    .where('tenantId', '=', tx.tenantId)
    .where('featured', '=', true)
    .where('archivedAt', 'is', null)
    .where('active', '=', true)
    .executeTakeFirst();
}

/** Os pedidos do telefone com este cupom (regra 5). */
export async function countPhoneUses(
  tx: TenantTx,
  couponId: string,
  phone: string,
): Promise<number> {
  const row = await tx
    .selectFrom('orders')
    .select((eb) => eb.fn.countAll().as('uses'))
    .where('tenantId', '=', tx.tenantId)
    .where('couponId', '=', couponId)
    .where('customerPhone', '=', phone)
    .where('status', 'not in', NOT_COUNTED)
    .executeTakeFirstOrThrow();
  return Number(row.uses);
}

/** C6: o telefone tem algum pedido no tenant, com ou sem cupom (regra 6). */
export async function hasOrderByPhone(tx: TenantTx, phone: string): Promise<boolean> {
  const row = await tx
    .selectFrom('orders')
    .select('id')
    .where('tenantId', '=', tx.tenantId)
    .where('customerPhone', '=', phone)
    .where('status', 'not in', NOT_COUNTED)
    .limit(1)
    .executeTakeFirst();
  return row !== undefined;
}

/** Decisão 136: pedido com o cupom que não foi recusado nem cancelado. Sem pedido, 0. */
export async function countUses(tx: TenantTx, couponIds: string[]): Promise<Map<string, number>> {
  const uses = new Map<string, number>(couponIds.map((id) => [id, 0]));
  if (couponIds.length === 0) return uses;
  const rows = await tx
    .selectFrom('orders')
    .select(['couponId', (eb) => eb.fn.countAll().as('uses')])
    .where('tenantId', '=', tx.tenantId)
    .where('couponId', 'in', couponIds)
    .where('status', 'not in', NOT_COUNTED)
    .groupBy('couponId')
    .execute();
  for (const row of rows) if (row.couponId !== null) uses.set(row.couponId, Number(row.uses));
  return uses;
}

/** Decisão 142: tira o divulgado atual (menos `exceptId`), para o índice aceitar o novo. */
export async function clearFeatured(tx: TenantTx, exceptId?: string): Promise<void> {
  let query = tx
    .updateTable('coupons')
    .set({ featured: false, version: sql<number>`version + 1`, updatedAt: sql<Date>`now()` })
    .where('tenantId', '=', tx.tenantId)
    .where('featured', '=', true);
  if (exceptId !== undefined) query = query.where('id', '!=', exceptId);
  await query.execute();
}

export function insertCoupon(tx: TenantTx, id: string, fields: CouponFields): Promise<CouponRow> {
  return tx
    .insertInto('coupons')
    .values({ id, tenantId: tx.tenantId, ...columns(fields) })
    .returningAll()
    .executeTakeFirstOrThrow();
}

export function updateCoupon(
  tx: TenantTx,
  id: string,
  version: number,
  fields: CouponFields,
): Promise<CouponRow> {
  return tx
    .updateTable('coupons')
    .set({ ...columns(fields), version: version + 1, updatedAt: sql<Date>`now()` })
    .where('tenantId', '=', tx.tenantId)
    .where('id', '=', id)
    .returningAll()
    .executeTakeFirstOrThrow();
}

export async function archiveCoupon(tx: TenantTx, id: string, version: number): Promise<void> {
  await tx
    .updateTable('coupons')
    .set({
      archivedAt: sql<Date>`now()`,
      featured: false,
      version: version + 1,
      updatedAt: sql<Date>`now()`,
    })
    .where('tenantId', '=', tx.tenantId)
    .where('id', '=', id)
    .execute();
}
