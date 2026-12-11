// Esgotar, modo e configurações (spec 004, 9.3), agora sobre o cardápio novo (spec 013).
// Os alvos e as permissões estão em catalog-availability.menu.test.ts.
import { AvailabilityResult, CatalogSettings, PublicMenu } from '@foodflow/contracts';
import { sql } from 'kysely';
import { describe, expect, it, vi } from 'vitest';
import { createTestApp } from '../../../../test/http.js';
import { withTenant } from '../../../platform/db/with-tenant.js';
import { availabilitySetup, menuIds, type AvailabilitySetup } from './fixtures.js';

// Cada login roda o scrypt de verdade, que é lento de propósito.
vi.setConfig({ testTimeout: 30_000 });

const A = '/staff/catalog/availability';
const S = '/staff/catalog/settings';

const setSoldOut = (base: AvailabilitySetup, id: string, soldOut: boolean) =>
  base.send('PUT', A, { target: 'menu_product', id, soldOut });

const putMode = (base: AvailabilitySetup, version: number, soldOutMode: string) =>
  base.send('PUT', S, { version, soldOutMode });

/** Resposta de erro sem o requestId, que muda a cada chamada. */
async function errorOf(res: Response) {
  const { error } = (await res.json()) as { error: { code: string } };
  return { status: res.status, code: error.code };
}

interface SoldOutRow {
  soldOut: boolean;
  soldOutUntil: Date | null;
  version: number;
  updatedAt: Date;
}

const rowOf = (tenantId: string, id: string) =>
  withTenant({ tenantId, accountId: null }, async (tx) => {
    const { rows } = await sql<SoldOutRow>`
      select sold_out, sold_out_until, version, updated_at
      from menu_products where id = ${id}`.execute(tx);
    return rows[0]!;
  });

const cocaSoldOut = async (host: string) =>
  PublicMenu.parse(
    await (await createTestApp().app.request(`/api/public/stores/by-host/${host}/menu`)).json(),
  )
    .categories.flatMap((c) => c.products)
    .find((p) => p.name === 'Coca-Cola')!.soldOut;

describe('esgotar', () => {
  it('o esgotado vencido volta sozinho', async () => {
    const base = await availabilitySetup();
    const id = (await menuIds(base.tenantId)).menu_product;
    await setSoldOut(base, id, true);
    expect(await cocaSoldOut(base.host)).toBe(true);

    await withTenant({ tenantId: base.tenantId, accountId: null }, (tx) =>
      sql`update menu_products set sold_out_until = now() - interval '1 minute' where id = ${id}`.execute(
        tx,
      ),
    );

    expect(await cocaSoldOut(base.host)).toBe(false);
  });

  it('desmarcar zera sold_out e sold_out_until', async () => {
    const base = await availabilitySetup();
    const id = (await menuIds(base.tenantId)).menu_product;
    await setSoldOut(base, id, true);

    const res = await setSoldOut(base, id, false);

    expect(AvailabilityResult.parse(await res.json())).toMatchObject({
      soldOut: false,
      until: null,
    });
    expect(await rowOf(base.tenantId, id)).toMatchObject({ soldOut: false, soldOutUntil: null });
  });

  it('esgotar não muda o version, mas muda o updated_at', async () => {
    const base = await availabilitySetup();
    const id = (await menuIds(base.tenantId)).menu_product;
    const before = await rowOf(base.tenantId, id);

    await setSoldOut(base, id, true);

    const after = await rowOf(base.tenantId, id);
    expect(after.version).toBe(before.version);
    expect(after.updatedAt.getTime()).toBeGreaterThan(before.updatedAt.getTime());
  });

  it('trocar o modo não mexe no until já gravado', async () => {
    const base = await availabilitySetup();
    const id = (await menuIds(base.tenantId)).menu_product;
    const first = AvailabilityResult.parse(await (await setSoldOut(base, id, true)).json());
    expect(first.until).not.toBeNull();

    expect((await putMode(base, 0, 'manual')).status).toBe(200);

    expect(await rowOf(base.tenantId, id)).toMatchObject({ soldOut: true });
    expect((await rowOf(base.tenantId, id)).soldOutUntil?.toISOString()).toBe(first.until);
  });
});

describe('configurações', () => {
  it('S1: sem linha vale next_day com version 0', async () => {
    const base = await availabilitySetup();

    const res = await base.send('GET', S);

    expect(res.status).toBe(200);
    expect(CatalogSettings.parse(await res.json())).toEqual({
      soldOutMode: 'next_day',
      version: 0,
      createdAt: null,
      updatedAt: null,
    });
  });

  it('S2: PUT com version 0 cria; com a versão antiga dá 409', async () => {
    const base = await availabilitySetup();

    const created = await putMode(base, 0, 'manual');
    expect(created.status).toBe(200);
    expect(CatalogSettings.parse(await created.json())).toMatchObject({
      soldOutMode: 'manual',
      version: 1,
    });

    const updated = await putMode(base, 1, 'next_day');
    expect(updated.status).toBe(200);
    expect(CatalogSettings.parse(await updated.json()).version).toBe(2);

    const stale = await putMode(base, 1, 'manual');
    expect(await errorOf(stale)).toEqual({ status: 409, code: 'version_conflict' });
    expect(CatalogSettings.parse(await (await base.send('GET', S)).json()).soldOutMode).toBe(
      'next_day',
    );
  });
});
