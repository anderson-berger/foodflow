// Um tenant com um membro logado e atalhos para cupons e pedidos. Só usa a API pública dos outros módulos.
import { randomBytes, randomUUID } from 'node:crypto';
import { StaffCoupon, type Role } from '@foodflow/contracts';
import { addMembership, createTenant, createUnitRaw } from '../../../../test/factories.js';
import { fakeClock } from '../../../../test/http.js';
import { authApp, createLogin } from '../../../platform/auth/__tests__/helpers.js';
import { getDb } from '../../../platform/db/kysely.js';
import { withTenant } from '../../../platform/db/with-tenant.js';
import { newId } from '../../../platform/ids.js';

export const RULE = { kind: 'percent', percent: 10, minOrderCents: 0 } as const;

/** O corpo mínimo do POST; `extra` sobrescreve campos. */
export const couponBody = (extra: Record<string, unknown> = {}) => ({
  code: 'ABC10',
  rule: RULE,
  startsOn: null,
  endsOn: null,
  maxUses: null,
  maxUsesPerPhone: null,
  firstOrderOnly: false,
  active: true,
  featured: false,
  ...extra,
});

export async function couponsSetup(clock = fakeClock(), role: Role = 'owner') {
  const app = authApp({ clock });
  const tenantId = (await createTenant()).id;
  const account = await createLogin();
  await addMembership(tenantId, account.id, role);
  const cookie = await app.signIn(account.email);
  const send = (method: 'GET' | 'POST' | 'PATCH', path: string, body?: unknown) =>
    app.request(path, { method, cookie, ...(body === undefined ? {} : { body }) });
  return { app, clock, tenantId, cookie, send };
}

export type CouponsSetup = Awaited<ReturnType<typeof couponsSetup>>;

export const parseCoupon = async (res: Response) => StaffCoupon.parse(await res.json());

/** Grava o cupom direto no banco. Devolve o id. */
export async function insertCoupon(
  tenantId: string,
  extra: Partial<{ code: string; archivedAt: Date; maxUses: number; featured: boolean }> = {},
): Promise<string> {
  const id = newId();
  await withTenant({ tenantId, accountId: null }, (tx) =>
    tx
      .insertInto('coupons')
      .values({ id, tenantId, code: 'ABC10', kind: 'percent', percent: 10, ...extra })
      .execute(),
  );
  return id;
}

/** Grava um pedido com cupom direto no banco (checks da tabela orders). */
export async function insertOrder(
  tenantId: string,
  couponId: string,
  status: 'pending' | 'completed' | 'rejected' | 'cancelled',
  unitId?: string,
): Promise<void> {
  const unit = unitId ?? (await createUnitRaw(tenantId));
  const finished = status !== 'pending';
  const now = new Date();
  const count = await getDb()
    .selectFrom('orders')
    .select((eb) => eb.fn.countAll().as('n'))
    .where('tenantId', '=', tenantId)
    .executeTakeFirstOrThrow();
  await withTenant({ tenantId, accountId: null }, (tx) =>
    tx
      .insertInto('orders')
      .values({
        id: newId(),
        tenantId,
        unitId: unit,
        number: Number(count.n) + 1,
        status,
        fulfillment: 'pickup',
        paymentMethod: 'cash',
        customerName: 'Maria Silva',
        customerPhone: '11987654321',
        subtotalCents: 5000,
        discountCents: 500,
        totalCents: 4500,
        couponId,
        couponCode: 'ABC10',
        deliveryFeeCents: 0,
        minutesMin: 20,
        minutesMax: 30,
        trackingTokenHash: randomBytes(32),
        idempotencyKey: randomUUID(),
        ...(status === 'completed' ? { acceptedAt: now } : {}),
        ...(finished ? { finishedAt: now } : {}),
        ...(status === 'rejected' || status === 'cancelled' ? { statusReason: 'Sem motivo' } : {}),
      })
      .execute(),
  );
}

export const couponRow = (tenantId: string, id: string) =>
  withTenant({ tenantId, accountId: null }, (tx) =>
    tx.selectFrom('coupons').selectAll().where('id', '=', id).executeTakeFirst(),
  );
