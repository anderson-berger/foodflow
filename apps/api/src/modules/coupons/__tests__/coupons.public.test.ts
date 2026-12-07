// A prévia pública do cupom (pedidos/cupom: C1 a C9; spec 008, 4.1 e seção 7).
import { randomBytes, randomUUID } from 'node:crypto';
import { PublicCoupon } from '@foodflow/contracts';
import { describe, expect, it, vi } from 'vitest';
import { createTenant, createUnitRaw } from '../../../../test/factories.js';
import { createTestApp, fakeClock } from '../../../../test/http.js';
import { tenantDomainsRepo } from '../../../platform/db/global-repos/tenant-domains.repo.js';
import { withTenant } from '../../../platform/db/with-tenant.js';
import { newId } from '../../../platform/ids.js';
import { insertOrder } from './fixtures.js';

vi.setConfig({ testTimeout: 30_000 });

const SECRET = 's3gredo';
const PHONE = '11987654321';

/** Um IP novo por teste: cada um tem a própria cota de 30 por hora. */
const randomIp = (): string => Array.from(randomBytes(4), (byte) => byte).join('.');

async function previewStore() {
  const tenant = await createTenant();
  const host = `${newId()}.loja.localhost`;
  await tenantDomainsRepo.insert({ host, tenantId: tenant.id, kind: 'platform' });
  return { tenantId: tenant.id, host };
}
type PreviewStore = Awaited<ReturnType<typeof previewStore>>;

interface Options {
  origin?: string | null;
  ip?: string;
  clock?: ReturnType<typeof fakeClock>;
}

/** O que a loja manda: Origin do próprio host e JSON. */
async function check(store: PreviewStore, body: unknown, options: Options = {}): Promise<Response> {
  const { app } = createTestApp({
    config: { originSecret: SECRET },
    ...(options.clock ? { clock: options.clock } : {}),
  });
  const origin = options.origin === undefined ? `https://${store.host}` : options.origin;
  return app.request(`/api/public/stores/by-host/${store.host}/coupons/check`, {
    method: 'POST',
    headers: {
      'x-origin-secret': SECRET,
      'cloudfront-viewer-address': `${options.ip ?? randomIp()}:443`,
      'content-type': 'application/json',
      ...(origin === null ? {} : { origin }),
    },
    body: JSON.stringify(body),
  });
}

/** Grava o cupom direto no banco. Sem campo, é o ABC10: 10%, sem mínimo, sem limite. */
async function addCoupon(tenantId: string, over: Record<string, unknown> = {}): Promise<string> {
  const id = newId();
  await withTenant({ tenantId, accountId: null }, (tx) =>
    tx
      .insertInto('coupons')
      .values({ id, tenantId, code: 'ABC10', kind: 'percent', percent: 10, ...over })
      .execute(),
  );
  return id;
}

/** O corpo do erro sem o requestId, para comparar as recusas. */
async function failure(res: Response) {
  const json = (await res.json()) as { error: { code: string; requestId?: string } };
  const error = { ...json.error };
  delete error.requestId;
  return { status: res.status, error };
}

const codeOf = async (res: Response) => (await failure(res)).error.code;

/** Um pedido do telefone sem cupom, direto no banco. */
async function insertPlainOrder(
  tenantId: string,
  status: 'completed' | 'rejected',
  phone = PHONE,
): Promise<void> {
  const unit = await withTenant({ tenantId, accountId: null }, async (tx) => {
    const found = await tx.selectFrom('units').select('id').limit(1).executeTakeFirst();
    return found?.id;
  });
  const unitId = unit ?? (await createUnitRaw(tenantId));
  const now = new Date();
  await withTenant({ tenantId, accountId: null }, async (tx) => {
    const count = await tx
      .selectFrom('orders')
      .select((eb) => eb.fn.countAll().as('n'))
      .where('tenantId', '=', tenantId)
      .executeTakeFirstOrThrow();
    await tx
      .insertInto('orders')
      .values({
        id: newId(),
        tenantId,
        unitId,
        number: Number(count.n) + 1,
        status,
        fulfillment: 'pickup',
        paymentMethod: 'cash',
        customerName: 'Maria Silva',
        customerPhone: phone,
        subtotalCents: 5000,
        totalCents: 5000,
        deliveryFeeCents: 0,
        minutesMin: 20,
        minutesMax: 30,
        trackingTokenHash: randomBytes(32),
        idempotencyKey: randomUUID(),
        finishedAt: now,
        ...(status === 'completed' ? { acceptedAt: now } : { statusReason: 'Sem motivo' }),
      })
      .execute();
  });
}

describe('C1. código normalizado', () => {
  it('" abc10 " devolve o cupom público', async () => {
    const s = await previewStore();
    await addCoupon(s.tenantId, {
      minOrderCents: 5000,
      endsOn: '2027-12-31',
    });

    const res = await check(s, { code: ' abc10 ' });

    expect(res.status).toBe(200);
    expect(PublicCoupon.parse(await res.json())).toEqual({
      code: 'ABC10',
      rule: { kind: 'percent', percent: 10, minOrderCents: 5000 },
      firstOrderOnly: false,
      endsOn: '2027-12-31',
    });
  });
});

describe('C2 (V4). o que não existe para o cliente', () => {
  it('pausado, arquivado, inexistente e de outro tenant dão o mesmo 422', async () => {
    const s = await previewStore();
    const other = await previewStore();
    await addCoupon(s.tenantId, { code: 'PAUSADO', active: false });
    await addCoupon(s.tenantId, { code: 'ARQUIVADO', archivedAt: new Date() });
    await addCoupon(other.tenantId, { code: 'OUTRA' });

    const results = [];
    for (const code of ['PAUSADO', 'ARQUIVADO', 'NAOEXISTE', 'OUTRA']) {
      results.push(await failure(await check(s, { code })));
    }

    expect(results[0]).toMatchObject({ status: 422, error: { code: 'coupon_not_found' } });
    for (const result of results) expect(result).toEqual(results[0]);
  });
});

describe('C3 (V5). datas pelo fuso do restaurante', () => {
  it('antes do início: coupon_not_started com a data no issue', async () => {
    const s = await previewStore();
    await addCoupon(s.tenantId, { startsOn: '2026-01-02' });

    const res = await check(
      s,
      { code: 'ABC10' },
      { clock: fakeClock(new Date('2026-01-01T12:00:00Z')) },
    );

    const json = (await res.json()) as { error: { code: string; details: unknown } };
    expect(res.status).toBe(422);
    expect(json.error.code).toBe('coupon_not_started');
    expect(json.error.details).toEqual([{ path: 'startsOn', issue: '2026-01-02' }]);
  });

  it('endsOn 31/12: às 02:30Z ainda vale (23:30 em São Paulo); às 03:00Z expirou', async () => {
    const s = await previewStore();
    await addCoupon(s.tenantId, { endsOn: '2026-12-31' });

    const still = await check(
      s,
      { code: 'ABC10' },
      { clock: fakeClock(new Date('2027-01-01T02:30:00Z')) },
    );
    const over = await check(
      s,
      { code: 'ABC10' },
      { clock: fakeClock(new Date('2027-01-01T03:00:00Z')) },
    );

    expect(still.status).toBe(200);
    expect(over.status).toBe(422);
    expect(await codeOf(over)).toBe('coupon_expired');
  });
});

describe('C4. limite total', () => {
  it('dois pendentes esgotam; um pendente e um cancelado não', async () => {
    const s = await previewStore();
    const full = await addCoupon(s.tenantId, { code: 'CHEIO', maxUses: 2 });
    const free = await addCoupon(s.tenantId, { code: 'LIVRE', maxUses: 2 });
    await insertOrder(s.tenantId, full, 'pending');
    await insertOrder(s.tenantId, full, 'pending');
    await insertOrder(s.tenantId, free, 'pending');
    await insertOrder(s.tenantId, free, 'cancelled');

    const exhausted = await check(s, { code: 'CHEIO' });
    const open = await check(s, { code: 'LIVRE' });

    expect(exhausted.status).toBe(422);
    expect(await codeOf(exhausted)).toBe('coupon_exhausted');
    expect(open.status).toBe(200);
  });
});

describe('C5. limite por telefone', () => {
  it('o telefone que já usou recusa; outro telefone e sem telefone passam', async () => {
    const s = await previewStore();
    const id = await addCoupon(s.tenantId, { maxUsesPerPhone: 1 });
    await insertOrder(s.tenantId, id, 'pending');

    const used = await check(s, { code: 'ABC10', phone: PHONE });
    const other = await check(s, { code: 'ABC10', phone: '11911112222' });
    const none = await check(s, { code: 'ABC10' });

    expect(used.status).toBe(422);
    expect(await codeOf(used)).toBe('coupon_phone_limit');
    expect(other.status).toBe(200);
    expect(none.status).toBe(200);
  });
});

describe('C6 (V9). primeiro pedido', () => {
  it('pedido concluído recusa; só um recusado passa; sem telefone passa', async () => {
    const s = await previewStore();
    await addCoupon(s.tenantId, { firstOrderOnly: true });
    await insertPlainOrder(s.tenantId, 'completed', PHONE);
    await insertPlainOrder(s.tenantId, 'rejected', '11911112222');

    const has = await check(s, { code: 'ABC10', phone: PHONE });
    const onlyRejected = await check(s, { code: 'ABC10', phone: '11911112222' });
    const none = await check(s, { code: 'ABC10' });

    expect(has.status).toBe(422);
    expect(await codeOf(has)).toBe('coupon_first_order_only');
    expect(onlyRejected.status).toBe(200);
    expect(none.status).toBe(200);
  });
});

describe('C7. ordem da conferência', () => {
  it('pausado e expirado: coupon_not_found; expirado e esgotado: coupon_expired', async () => {
    const s = await previewStore();
    await addCoupon(s.tenantId, { code: 'PAUSADO', active: false, endsOn: '2000-01-01' });
    const id = await addCoupon(s.tenantId, { code: 'VENCIDO', endsOn: '2000-01-01', maxUses: 1 });
    await insertOrder(s.tenantId, id, 'pending');

    expect(await codeOf(await check(s, { code: 'PAUSADO' }))).toBe('coupon_not_found');
    expect(await codeOf(await check(s, { code: 'VENCIDO' }))).toBe('coupon_expired');
  });
});

describe('C8. throttle por IP', () => {
  it('a 31ª prévia do mesmo IP dá 429 too_many_attempts', async () => {
    const s = await previewStore();
    const ip = randomIp();

    for (let i = 0; i < 30; i++) {
      expect(await codeOf(await check(s, { code: 'ABC10' }, { ip }))).toBe('coupon_not_found');
    }
    const last = await check(s, { code: 'ABC10' }, { ip });

    expect(last.status).toBe(429);
    expect(await codeOf(last)).toBe('too_many_attempts');
  });
});

describe('C9. Origin da loja', () => {
  it('sem o Origin, recusa como o envio do pedido', async () => {
    const s = await previewStore();
    await addCoupon(s.tenantId);

    const noOrigin = await check(s, { code: 'ABC10' }, { origin: null });
    const foreign = await check(s, { code: 'ABC10' }, { origin: 'https://outra.localhost' });

    expect(noOrigin.status).toBe(403);
    expect(foreign.status).toBe(403);
  });
});
