// Esgotado do cardápio novo (spec 013, 4.5 e 7; tarefa cardapio/disponibilidade: C5, alvos menu_*).
import { AvailabilityResult, PublicMenu, StaffMenu } from '@foodflow/contracts';
import { sql } from 'kysely';
import { describe, expect, it, vi } from 'vitest';
import { createTestApp } from '../../../../test/http.js';
import { withTenant } from '../../../platform/db/with-tenant.js';
import { DEMO_MENU_SEED, seedMenu } from '../../menu/index.js';
import { availabilitySetup, type AvailabilitySetup } from './fixtures.js';

// Cada login roda o scrypt de verdade, que é lento de propósito.
vi.setConfig({ testTimeout: 30_000 });

const A = '/staff/catalog/availability';
const HOUR = 3_600_000;

type MenuTarget = 'menu_product' | 'menu_variant' | 'menu_option';

/** A loja de demonstração com o cardápio novo semeado. */
async function menuSetup(role: Parameters<typeof availabilitySetup>[0] = 'owner') {
  const base = await availabilitySetup(role);
  await withTenant({ tenantId: base.tenantId, accountId: null }, (tx) =>
    seedMenu(tx, DEMO_MENU_SEED),
  );
  return base;
}

const one = (tenantId: string, query: ReturnType<typeof sql<{ id: string }>>) =>
  withTenant({ tenantId, accountId: null }, async (tx) => {
    const { rows } = await query.execute(tx);
    if (!rows[0]) throw new Error('registro não achado no seed');
    return rows[0].id;
  });

/** Os ids do cardápio de demonstração: Coca-Cola, a 2 L dela, o adicional Chocolate e a opção de combo da 2 L. */
async function ids(tenantId: string) {
  const [product, variant, option, comboOption] = await Promise.all([
    one(tenantId, sql<{ id: string }>`select id from menu_products where name = 'Coca-Cola'`),
    one(
      tenantId,
      sql<{
        id: string;
      }>`select v.id from menu_variants v join menu_products p on p.id = v.product_id
        where p.name = 'Coca-Cola' and v.name = '2 L'`,
    ),
    one(tenantId, sql<{ id: string }>`select id from menu_option_items where name = 'Chocolate'`),
    one(
      tenantId,
      sql<{ id: string }>`select i.id from menu_option_items i
        join menu_variants v on v.id = i.variant_id join menu_products p on p.id = v.product_id
        where p.name = 'Coca-Cola' and v.name = '2 L'`,
    ),
  ]);
  return {
    menu_product: product,
    menu_variant: variant,
    menu_option: option,
    comboOption,
  };
}

const TARGETS: { target: MenuTarget; notFound: string }[] = [
  { target: 'menu_product', notFound: 'product_not_found' },
  { target: 'menu_variant', notFound: 'variant_not_found' },
  { target: 'menu_option', notFound: 'option_not_found' },
];

const put = (base: AvailabilitySetup, target: MenuTarget, id: string, soldOut: boolean) =>
  base.send('PUT', A, { target, id, soldOut });

async function errorOf(res: Response) {
  const { error } = (await res.json()) as { error: { code: string } };
  return { status: res.status, code: error.code };
}

const publicMenu = async (host: string) =>
  PublicMenu.parse(
    await (await createTestApp().app.request(`/api/public/stores/by-host/${host}/menu`)).json(),
  );

const staffMenu = async (base: AvailabilitySetup) =>
  StaffMenu.parse(await (await base.send('GET', '/staff/menu')).json());

const cocaOf = (menu: PublicMenu) =>
  menu.categories.flatMap((c) => c.products).find((p) => p.name === 'Coca-Cola')!;
const comboItemsOf = (menu: PublicMenu) =>
  menu.optionGroups.flatMap((g) => g.items).filter((i) => i.variantId !== null);

describe('alvos do cardápio novo', () => {
  it.each(TARGETS)('$target esgota com o until do modo e reativa', async ({ target }) => {
    const base = await menuSetup();
    const id = (await ids(base.tenantId))[target];

    const res = await put(base, target, id, true);

    expect(res.status).toBe(200);
    const result = AvailabilityResult.parse(await res.json());
    expect(result).toMatchObject({ target, id, soldOut: true });
    const until = new Date(result.until!).getTime();
    expect(until).toBeGreaterThan(Date.now());
    expect(until).toBeLessThanOrEqual(Date.now() + 24 * HOUR);

    const back = await put(base, target, id, false);
    expect(AvailabilityResult.parse(await back.json())).toEqual({
      target,
      id,
      soldOut: false,
      until: null,
    });
  });

  it('no modo manual o until fica nulo', async () => {
    const base = await menuSetup();
    expect(
      (await base.send('PUT', '/staff/catalog/settings', { version: 0, soldOutMode: 'manual' }))
        .status,
    ).toBe(200);
    const id = (await ids(base.tenantId)).menu_product;

    const result = AvailabilityResult.parse(
      await (await put(base, 'menu_product', id, true)).json(),
    );

    expect(result.until).toBeNull();
  });

  it('não mexe no version', async () => {
    const base = await menuSetup();
    const id = (await ids(base.tenantId)).menu_product;
    const before = (await staffMenu(base)).products.find((p) => p.id === id)!;

    await put(base, 'menu_product', id, true);

    const after = (await staffMenu(base)).products.find((p) => p.id === id)!;
    expect(after.version).toBe(before.version);
    expect(after.availability.soldOut).toBe(true);
  });

  it.each(TARGETS)('id inexistente e de outro tenant em $target dão 422', async (t) => {
    const base = await menuSetup();
    const other = await menuSetup();
    const foreign = (await ids(other.tenantId))[t.target];

    expect(await errorOf(await put(base, t.target, foreign, true))).toEqual({
      status: 422,
      code: t.notFound,
    });
    expect(await errorOf(await put(base, t.target, crypto.randomUUID(), true))).toEqual({
      status: 422,
      code: t.notFound,
    });
  });

  it('a opção de combo não se esgota pelo menu_option', async () => {
    const base = await menuSetup();
    const { comboOption } = await ids(base.tenantId);

    expect(await errorOf(await put(base, 'menu_option', comboOption, true))).toEqual({
      status: 422,
      code: 'option_not_found',
    });
    expect(comboItemsOf(await publicMenu(base.host)).every((i) => !i.soldOut)).toBe(true);
  });
});

describe('o StaffMenu e o PublicMenu refletem o esgotado', () => {
  it('produto esgotado: StaffMenu, loja e opção de combo', async () => {
    const base = await menuSetup();
    const id = (await ids(base.tenantId)).menu_product;

    await put(base, 'menu_product', id, true);

    expect((await staffMenu(base)).products.find((p) => p.id === id)!.availability.soldOut).toBe(
      true,
    );
    const menu = await publicMenu(base.host);
    expect(cocaOf(menu).soldOut).toBe(true);
    expect(comboItemsOf(menu).filter((i) => i.soldOut)).toHaveLength(2);
  });

  it('C5: variação esgotada esgota a opção de combo dela, e reativar devolve', async () => {
    const base = await menuSetup();
    const { menu_variant: variantId, comboOption } = await ids(base.tenantId);

    await put(base, 'menu_variant', variantId, true);

    const sold = await publicMenu(base.host);
    expect(cocaOf(sold).variants.find((v) => v.id === variantId)!.soldOut).toBe(true);
    expect(cocaOf(sold).soldOut).toBe(false);
    expect(comboItemsOf(sold).find((i) => i.id === comboOption)!.soldOut).toBe(true);
    expect(comboItemsOf(sold).filter((i) => i.soldOut)).toHaveLength(1);

    await put(base, 'menu_variant', variantId, false);
    expect(comboItemsOf(await publicMenu(base.host)).every((i) => !i.soldOut)).toBe(true);
  });

  it('adicional esgotado aparece esgotado na loja', async () => {
    const base = await menuSetup();
    const id = (await ids(base.tenantId)).menu_option;

    await put(base, 'menu_option', id, true);

    const items = (await publicMenu(base.host)).optionGroups.flatMap((g) => g.items);
    expect(items.find((i) => i.id === id)!.soldOut).toBe(true);
  });
});

describe('permissão', () => {
  it('o atendente esgota', async () => {
    const base = await menuSetup('attendant');
    const id = (await ids(base.tenantId)).menu_product;

    expect((await put(base, 'menu_product', id, true)).status).toBe(200);
  });

  it('o entregador não tem a permissão: 403', async () => {
    const base = await menuSetup('courier');
    const id = (await ids(base.tenantId)).menu_product;

    expect((await put(base, 'menu_product', id, true)).status).toBe(403);
  });
});
