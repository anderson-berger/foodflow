// A11: um tenant não vê nem mexe nos cupons de outro (guia de módulo novo, seção 6).
import { describe, expect, it, vi } from 'vitest';
import { couponBody, couponsSetup, parseCoupon } from './fixtures.js';

// Cada login roda o scrypt de verdade, que é lento de propósito.
vi.setConfig({ testTimeout: 30_000 });

describe('A11. isolamento entre tenants', () => {
  it('o tenant B não lista, edita nem arquiva o cupom de A, e pode repetir o código', async () => {
    const a = await couponsSetup();
    const b = await couponsSetup();
    const coupon = await parseCoupon(await a.send('POST', '/staff/coupons', couponBody()));

    const listed = (await (await b.send('GET', '/staff/coupons')).json()) as { coupons: unknown[] };
    expect(listed.coupons).toEqual([]);
    const edit = await b.send('PATCH', `/staff/coupons/${coupon.id}`, {
      version: 1,
      active: false,
    });
    expect(edit.status).toBe(404);
    const archive = await b.send('POST', `/staff/coupons/${coupon.id}/archive`, { version: 1 });
    expect(archive.status).toBe(404);
    expect((await b.send('POST', '/staff/coupons', couponBody())).status).toBe(201);
  });
});
