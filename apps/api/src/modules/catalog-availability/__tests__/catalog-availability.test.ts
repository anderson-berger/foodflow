// Esgotar e desmarcar (spec 004, 9.3; decisão 196), agora sobre o cardápio novo (spec 013).
// Os alvos e as permissões estão em catalog-availability.menu.test.ts.
import { AvailabilityResult, PublicMenu } from '@foodflow/contracts';
import { sql } from 'kysely';
import { describe, expect, it, vi } from 'vitest';
import { createTestApp } from '../../../../test/http.js';
import { withTenant } from '../../../platform/db/with-tenant.js';
import { availabilitySetup, menuIds, type AvailabilitySetup } from './fixtures.js';

// Cada login roda o scrypt de verdade, que é lento de propósito.
vi.setConfig({ testTimeout: 30_000 });

const A = '/staff/catalog/availability';

const setSoldOut = (base: AvailabilitySetup, id: string, soldOut: boolean) =>
  base.send('PUT', A, { target: 'menu_product', id, soldOut });

interface SoldOutRow {
  soldOut: boolean;
  version: number;
  updatedAt: Date;
}

const rowOf = (tenantId: string, id: string) =>
  withTenant({ tenantId, accountId: null }, async (tx) => {
    const { rows } = await sql<SoldOutRow>`
      select sold_out, version, updated_at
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
  it('o esgotado não volta sozinho, mesmo com o relógio do banco adiantado', async () => {
    const base = await availabilitySetup();
    const id = (await menuIds(base.tenantId)).menu_product;
    await setSoldOut(base, id, true);
    expect(await cocaSoldOut(base.host)).toBe(true);

    // Envelhece a linha em dias: nada na leitura depende de hora.
    await withTenant({ tenantId: base.tenantId, accountId: null }, (tx) =>
      sql`update menu_products set updated_at = now() - interval '3 days' where id = ${id}`.execute(
        tx,
      ),
    );

    expect(await cocaSoldOut(base.host)).toBe(true);
  });

  it('desmarcar libera o item na loja', async () => {
    const base = await availabilitySetup();
    const id = (await menuIds(base.tenantId)).menu_product;
    await setSoldOut(base, id, true);

    const res = await setSoldOut(base, id, false);

    expect(AvailabilityResult.parse(await res.json())).toMatchObject({ soldOut: false });
    expect(await rowOf(base.tenantId, id)).toMatchObject({ soldOut: false });
    expect(await cocaSoldOut(base.host)).toBe(false);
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
});
