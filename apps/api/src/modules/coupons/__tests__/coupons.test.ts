// A1 a A9 (tarefa cupons/api-admin; spec 008, V2, V3, V12, decisões 136 e 143).
import { randomUUID } from 'node:crypto';
import { StaffCouponList } from '@foodflow/contracts';
import { describe, expect, it, vi } from 'vitest';
import { fakeClock } from '../../../../test/http.js';
import { errorCode } from '../../../platform/auth/__tests__/helpers.js';
import {
  couponBody,
  couponRow,
  couponsSetup,
  insertCoupon,
  insertOrder,
  parseCoupon,
  type CouponsSetup,
} from './fixtures.js';

// Cada login roda o scrypt de verdade, que é lento de propósito.
vi.setConfig({ testTimeout: 30_000 });

const create = (s: CouponsSetup, extra: Record<string, unknown> = {}) =>
  s.send('POST', '/staff/coupons', couponBody(extra));

const list = async (s: CouponsSetup) =>
  StaffCouponList.parse(await (await s.send('GET', '/staff/coupons')).json()).coupons;

describe('A1 (V2). código', () => {
  it('normaliza, recusa repetido e libera depois de arquivar', async () => {
    const s = await couponsSetup();
    const first = await create(s, { code: ' abc10 ' });
    expect(first.status).toBe(201);
    const coupon = await parseCoupon(first);
    expect(coupon).toMatchObject({ code: 'ABC10', version: 1, uses: 0, situation: 'active' });

    const dup = await create(s, { code: 'ABC10' });
    expect(dup.status).toBe(409);
    expect(await errorCode(dup)).toBe('coupon_code_taken');

    const archived = await s.send('POST', `/staff/coupons/${coupon.id}/archive`, { version: 1 });
    expect(archived.status).toBe(204);
    expect((await create(s, { code: 'ABC10' })).status).toBe(201);
  });
});

describe('A2 (V3). entrada inválida', () => {
  it('fixed com mínimo igual, percent 100 e datas invertidas dão 400 e não gravam', async () => {
    const s = await couponsSetup();
    const bodies = [
      { rule: { kind: 'fixed', amountCents: 2000, minOrderCents: 2000 } },
      { rule: { kind: 'percent', percent: 100, minOrderCents: 0 } },
      { startsOn: '2027-02-01', endsOn: '2027-01-01' },
    ];
    for (const extra of bodies) {
      const res = await create(s, extra);
      expect(res.status).toBe(400);
      expect(await errorCode(res)).toBe('validation_failed');
    }
    expect(await list(s)).toEqual([]);
  });
});

describe('A3. lista', () => {
  it('só os não arquivados, o mais novo primeiro', async () => {
    const s = await couponsSetup();
    await insertCoupon(s.tenantId, { code: 'VELHO', archivedAt: new Date() });
    const a = await parseCoupon(await create(s, { code: 'PRIMEIRO' }));
    const b = await parseCoupon(await create(s, { code: 'SEGUNDO' }));
    expect((await list(s)).map((c) => c.id)).toEqual([b.id, a.id]);
  });
});

describe('A4 (decisão 143). datas', () => {
  it('voltam como as strings enviadas, também no banco', async () => {
    const s = await couponsSetup();
    const body = { startsOn: '2027-01-31', endsOn: '2027-02-28' };
    const created = await parseCoupon(await create(s, body));
    expect(created).toMatchObject(body);
    expect((await list(s))[0]).toMatchObject(body);
    const row = await couponRow(s.tenantId, created.id);
    expect(row?.startsOn).toBe('2027-01-31');
    expect(typeof row?.startsOn).toBe('string');
  });
});

describe('A5. situação pelo relógio do restaurante', () => {
  it('endsOn 2026-12-31 vale até a meia-noite de São Paulo', async () => {
    const s = await couponsSetup(fakeClock(new Date('2027-01-01T02:30:00Z')));
    await create(s, { endsOn: '2026-12-31' });
    expect((await list(s))[0]?.situation).toBe('active');
    s.clock.current = new Date('2027-01-01T03:00:00Z');
    expect((await list(s))[0]?.situation).toBe('expired');
  });
});

describe('A6 (decisão 136). usos', () => {
  it('contam os pedidos que não foram recusados nem cancelados', async () => {
    const s = await couponsSetup();
    const id = await insertCoupon(s.tenantId, { maxUses: 3 });
    const other = await insertCoupon(s.tenantId, { code: 'OUTRO10' });
    await insertOrder(s.tenantId, id, 'pending');
    await insertOrder(s.tenantId, id, 'completed');
    await insertOrder(s.tenantId, id, 'rejected');
    await insertOrder(s.tenantId, id, 'cancelled');
    await insertOrder(s.tenantId, other, 'pending');
    const find = async () => (await list(s)).find((c) => c.id === id);
    expect(await find()).toMatchObject({ uses: 2, situation: 'active' });
    await insertOrder(s.tenantId, id, 'pending');
    expect(await find()).toMatchObject({ uses: 3, situation: 'exhausted' });
  });
});

describe('A7. editar', () => {
  it('pausa, confere versão, datas, código e troca a regra', async () => {
    const s = await couponsSetup();
    const c = await parseCoupon(await create(s, { startsOn: '2027-03-01' }));
    await create(s, { code: 'OUTRO10' });
    const patch = (body: unknown) => s.send('PATCH', `/staff/coupons/${c.id}`, body);

    const paused = await parseCoupon(await patch({ version: 1, active: false }));
    expect(paused).toMatchObject({ situation: 'paused', version: 2 });

    const stale = await patch({ version: 1, active: true });
    expect(stale.status).toBe(409);
    expect(await errorCode(stale)).toBe('version_conflict');

    const dates = await patch({ version: 2, endsOn: '2027-02-01' });
    expect(dates.status).toBe(400);
    const body = (await dates.json()) as { error: { details: { path: string }[] } };
    expect(body.error.details[0]?.path).toBe('endsOn');

    const taken = await patch({ version: 2, code: 'outro10' });
    expect(taken.status).toBe(409);
    expect(await errorCode(taken)).toBe('coupon_code_taken');

    const fixed = { kind: 'fixed', amountCents: 500, minOrderCents: 2000 };
    const ruled = await patch({ version: 2, rule: fixed });
    expect(ruled.status).toBe(200);
    expect((await parseCoupon(ruled)).rule).toEqual(fixed);
    const row = await couponRow(s.tenantId, c.id);
    expect(row).toMatchObject({ kind: 'fixed', amountCents: 500, percent: null });
  });
});

describe('A8 (V12). divulgar', () => {
  it('só um cupom divulgado por vez', async () => {
    const s = await couponsSetup();
    const a = await parseCoupon(await create(s, { code: 'AAA10', featured: true }));
    const b = await parseCoupon(await create(s, { code: 'BBB10', featured: true }));
    const featured = async () => (await list(s)).filter((c) => c.featured).map((c) => c.id);

    expect(await featured()).toEqual([b.id]);
    expect((await list(s)).find((c) => c.id === a.id)?.version).toBe(2);

    await s.send('PATCH', `/staff/coupons/${a.id}`, { version: 2, featured: true });
    expect(await featured()).toEqual([a.id]);

    await s.send('PATCH', `/staff/coupons/${a.id}`, { version: 3, featured: false });
    expect(await featured()).toEqual([]);
  });
});

describe('A9. arquivar', () => {
  it('sai da lista, não repete e solta o divulgado', async () => {
    const s = await couponsSetup();
    const c = await parseCoupon(await create(s, { featured: true }));
    const archive = (id: string, version: number) =>
      s.send('POST', `/staff/coupons/${id}/archive`, { version });

    const stale = await archive(c.id, 7);
    expect(stale.status).toBe(409);
    expect(await errorCode(stale)).toBe('version_conflict');
    expect((await archive(randomUUID(), 1)).status).toBe(404);

    const ok = await archive(c.id, 1);
    expect(ok.status).toBe(204);
    expect(await ok.text()).toBe('');
    expect(await list(s)).toEqual([]);
    expect((await archive(c.id, 2)).status).toBe(404);
    const edit = await s.send('PATCH', `/staff/coupons/${c.id}`, { version: 2, active: false });
    expect(edit.status).toBe(404);
    expect(await couponRow(s.tenantId, c.id)).toMatchObject({ featured: false, version: 2 });
  });
});
