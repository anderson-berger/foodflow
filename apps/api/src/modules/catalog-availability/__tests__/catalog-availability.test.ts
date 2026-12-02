// Esgotar, modo e configurações (spec 004, 9.3; tarefa 004/T06b: B4 a B7, B9, B10, B14, B15, A15, S1, S2).
import {
  AvailabilityResult,
  CatalogSettings,
  StaffProductCatalog,
  type AvailabilityTarget,
} from '@foodflow/contracts';
import { isOrderable } from '@foodflow/product-pricing';
import { sql } from 'kysely';
import { describe, expect, it, vi } from 'vitest';
import { withTenant } from '../../../platform/db/with-tenant.js';
import {
  availabilitySetup,
  idByName,
  productCatalogOf,
  publicCatalogs,
  soldOutInPublic,
  tableOf,
  targetIds,
  type AvailabilitySetup,
} from './fixtures.js';

// Cada login roda o scrypt de verdade, que é lento de propósito.
vi.setConfig({ testTimeout: 30_000 });

const A = '/staff/catalog/availability';
const S = '/staff/catalog/settings';
const HOUR = 3_600_000;

const TARGETS: { target: AvailabilityTarget; notFound: string }[] = [
  { target: 'pizza_flavor', notFound: 'flavor_not_found' },
  { target: 'pizza_option', notFound: 'option_not_found' },
  { target: 'product', notFound: 'product_not_found' },
  { target: 'product_variant', notFound: 'variant_not_found' },
  { target: 'product_option', notFound: 'option_not_found' },
];

const setAvailability = (
  base: AvailabilitySetup,
  target: AvailabilityTarget,
  id: string,
  soldOut: boolean,
) => base.send('PUT', A, { target, id, soldOut });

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

const rowOf = (tenantId: string, table: string, id: string) =>
  withTenant({ tenantId, accountId: null }, async (tx) => {
    const { rows } = await sql<SoldOutRow>`
      select sold_out, sold_out_until, version, updated_at
      from ${sql.table(table)} where id = ${id}`.execute(tx);
    return rows[0]!;
  });

const pudimId = (base: AvailabilitySetup) => idByName(base.tenantId, 'products', 'Pudim');

/** O Pudim no catálogo do admin, com o esgotado efetivo. */
async function staffPudim(base: AvailabilitySetup) {
  const res = await base.send('GET', '/staff/products/catalog');
  const catalog = StaffProductCatalog.parse(await res.json());
  return catalog.products.find((p) => p.name === 'Pudim')!;
}

const pudimPublic = async (base: AvailabilitySetup) =>
  (await productCatalogOf(base.host)).categories
    .flatMap((c) => c.products)
    .find((p) => p.name === 'Pudim')!;

describe('esgotar', () => {
  it('B4: modo manual e esgotar o Pudim', async () => {
    const base = await availabilitySetup();
    expect((await putMode(base, 0, 'manual')).status).toBe(200);
    const id = await pudimId(base);

    const res = await setAvailability(base, 'product', id, true);

    expect(res.status).toBe(200);
    expect(AvailabilityResult.parse(await res.json())).toEqual({
      target: 'product',
      id,
      soldOut: true,
      until: null,
    });
    expect((await pudimPublic(base)).soldOut).toBe(true);
  });

  it('B5: o esgotado vencido volta sozinho', async () => {
    const base = await availabilitySetup();
    const id = await pudimId(base);
    await setAvailability(base, 'product', id, true);
    expect((await pudimPublic(base)).soldOut).toBe(true);

    await withTenant({ tenantId: base.tenantId, accountId: null }, (tx) =>
      sql`update products set sold_out_until = now() - interval '1 minute' where id = ${id}`.execute(
        tx,
      ),
    );

    expect((await pudimPublic(base)).soldOut).toBe(false);
    expect((await staffPudim(base)).availability.soldOut).toBe(false);
  });

  it('B6: desmarcar zera sold_out e sold_out_until', async () => {
    const base = await availabilitySetup();
    const id = await pudimId(base);
    await setAvailability(base, 'product', id, true);

    const res = await setAvailability(base, 'product', id, false);

    expect(AvailabilityResult.parse(await res.json())).toMatchObject({
      soldOut: false,
      until: null,
    });
    expect(await rowOf(base.tenantId, 'products', id)).toMatchObject({
      soldOut: false,
      soldOutUntil: null,
    });
  });

  it('B7: esgotar a Coca-Cola não muda o version, mas muda o updated_at', async () => {
    const base = await availabilitySetup();
    const id = (await targetIds(base.tenantId)).product;
    const before = await rowOf(base.tenantId, 'products', id);

    await setAvailability(base, 'product', id, true);

    const after = await rowOf(base.tenantId, 'products', id);
    expect(after.version).toBe(before.version);
    expect(after.updatedAt.getTime()).toBeGreaterThan(before.updatedAt.getTime());
  });

  it.each(TARGETS)('B9: id de outro tenant em $target', async ({ target, notFound }) => {
    const base = await availabilitySetup();
    const other = await availabilitySetup();
    const foreign = (await targetIds(other.tenantId))[target];

    const res = await setAvailability(base, target, foreign, true);

    expect(await errorOf(res)).toEqual({ status: 422, code: notFound });
  });

  it('B10: trocar o modo não mexe no until já gravado', async () => {
    const base = await availabilitySetup();
    const id = await pudimId(base);
    const first = AvailabilityResult.parse(
      await (await setAvailability(base, 'product', id, true)).json(),
    );
    expect(first.until).not.toBeNull();

    expect((await putMode(base, 0, 'manual')).status).toBe(200);

    expect((await staffPudim(base)).availability).toEqual({ soldOut: true, until: first.until });
  });

  it.each(TARGETS)('B14: $target esgotado pela rota aparece no catálogo público', async (t) => {
    const base = await availabilitySetup();
    const id = (await targetIds(base.tenantId))[t.target];
    expect(soldOutInPublic(t.target, id, await publicCatalogs(base.host))).toBe(false);

    const res = await setAvailability(base, t.target, id, true);

    expect(res.status).toBe(200);
    expect(soldOutInPublic(t.target, id, await publicCatalogs(base.host))).toBe(true);
    expect((await rowOf(base.tenantId, tableOf(t.target), id)).soldOut).toBe(true);
  });

  it('B15: no modo next_day o until fica a menos de 24 h', async () => {
    const base = await availabilitySetup();

    const res = await setAvailability(base, 'product', await pudimId(base), true);

    const until = new Date(AvailabilityResult.parse(await res.json()).until!).getTime();
    expect(until).toBeGreaterThan(Date.now());
    expect(until).toBeLessThanOrEqual(Date.now() + 24 * HOUR);
  });

  it('A15: esgotar a única opção de um grupo obrigatório tira o produto do pedível', async () => {
    const base = await availabilitySetup('owner', {
      categories: [
        {
          name: 'Combos',
          products: [
            {
              name: 'Combo',
              variants: [{ name: 'Único', priceCents: 3000 }],
              groups: ['Molho'],
            },
          ],
        },
      ],
      optionGroups: [
        { name: 'Molho', minSelect: 1, maxSelect: 1, items: [{ name: 'Barbecue', priceCents: 0 }] },
      ],
    });
    const productId = await idByName(base.tenantId, 'products', 'Combo');
    const optionId = await idByName(base.tenantId, 'product_option_items', 'Barbecue');
    expect(isOrderable(await productCatalogOf(base.host), productId)).toBe(true);

    const res = await setAvailability(base, 'product_option', optionId, true);

    expect(res.status).toBe(200);
    expect(isOrderable(await productCatalogOf(base.host), productId)).toBe(false);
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
