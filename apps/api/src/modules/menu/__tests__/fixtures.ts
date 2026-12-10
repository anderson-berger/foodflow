// Lojas de teste do admin do cardápio unificado (spec 013).
import {
  StaffMenu,
  type MenuCategory,
  type MenuGrid,
  type MenuIngredient,
  type MenuSize,
  type MenuTier,
  type Role,
} from '@foodflow/contracts';
import { expect } from 'vitest';
import { addMembership, createTenant } from '../../../../test/factories.js';
import { type TestAppOptions } from '../../../../test/http.js';
import { authApp, createLogin } from '../../../platform/auth/__tests__/helpers.js';
import { withTenant, type TenantTx } from '../../../platform/db/with-tenant.js';
import { newId } from '../../../platform/ids.js';
import { toStaffMenu } from '../menu.mapper.js';
import * as repo from '../menu.repository.js';
import { loadStaffMenu } from '../menu.repository.js';

export const inTenant = <T>(tenantId: string, fn: (tx: TenantTx) => Promise<T>) =>
  withTenant({ tenantId, accountId: null }, fn);

/** Resposta de erro sem o requestId, que muda a cada chamada. */
export async function errorOf(res: Response) {
  const { error } = (await res.json()) as {
    error: { code: string; message: string; details?: { path: string; issue: string }[] };
  };
  return { status: res.status, ...error };
}

/** Tenant da fábrica, sem cardápio, e um membro logado com o papel pedido. */
export async function menuStaffSetup(role: Role = 'owner', options: TestAppOptions = {}) {
  const app = authApp(options);
  const tenant = await createTenant();
  const account = await createLogin();
  await addMembership(tenant.id, account.id, role);
  const cookie = await app.signIn(account.email);
  const send = (
    method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
    path: string,
    body?: unknown,
  ) => app.request(path, { method, cookie, ...(body === undefined ? {} : { body }) });
  const post = async <T>(path: string, body: unknown): Promise<T> => {
    const res = await send('POST', path, body);
    if (res.status !== 201) throw new Error(`POST ${path}: ${res.status}`);
    return (await res.json()) as T;
  };
  return {
    app,
    tenantId: tenant.id,
    cookie,
    send,
    createGrid: (name = 'Pizza', extra: object = {}) =>
      post<MenuGrid>('/staff/menu/grids', { name, ...extra }),
    createSize: (gridId: string, name: string, extra: object = {}) =>
      post<MenuSize>('/staff/menu/sizes', { gridId, name, maxParts: 2, ...extra }),
    createTier: (gridId: string, name: string, prices: { sizeId: string; priceCents: number }[]) =>
      post<MenuTier>('/staff/menu/tiers', { gridId, name, prices }),
    createCategory: (name: string, gridId?: string) =>
      post<MenuCategory>('/staff/menu/categories', { name, ...(gridId ? { gridId } : {}) }),
    createIngredient: (name: string) => post<MenuIngredient>('/staff/menu/ingredients', { name }),
  };
}

/** Como menuStaffSetup, com o cardápio de seedMenu já gravado. */
export async function seededMenuSetup(role: Role = 'owner', options: TestAppOptions = {}) {
  const setup = await menuStaffSetup(role, options);
  return { ...setup, menu: await seedMenu(setup.tenantId) };
}

export type MenuSend = Awaited<ReturnType<typeof menuStaffSetup>>['send'];

/** Ativa um tamanho pela API (a grade precisa estar sem pendência). */
export async function activateSize(send: MenuSend, size: MenuSize) {
  const res = await send('PATCH', `/staff/menu/sizes/${size.id}`, {
    version: size.version,
    active: true,
  });
  if (res.status !== 200) throw new Error(`activateSize: ${res.status}`);
  return (await res.json()) as MenuSize;
}

export async function staffMenuOf(send: MenuSend): Promise<StaffMenu> {
  const res = await send('GET', '/staff/menu');
  expect(res.status).toBe(200);
  return StaffMenu.parse(await res.json());
}

/** O cardápio lido direto do banco, para quem testa sem depender de catalog.read. */
export function fullMenuOf(tenantId: string): Promise<StaffMenu> {
  return inTenant(tenantId, async (tx) => toStaffMenu(await loadStaffMenu(tx)));
}

// ── Linhas de produto e opção, que as próximas tarefas passam a gravar pela API ──

export async function insertProduct(
  tenantId: string,
  categoryId: string,
  fields: { name?: string; tierId?: string; active?: boolean } = {},
): Promise<string> {
  const id = newId();
  await inTenant(tenantId, (tx) =>
    tx
      .insertInto('menuProducts')
      .values({
        id,
        tenantId,
        categoryId,
        name: fields.name ?? 'Produto',
        tierId: fields.tierId ?? null,
        active: fields.active ?? true,
      })
      .execute(),
  );
  return id;
}

export async function insertProductPrice(
  tenantId: string,
  productId: string,
  sizeId: string,
  priceCents: number,
): Promise<void> {
  await inTenant(tenantId, (tx) =>
    tx
      .insertInto('menuProductPrices')
      .values({ tenantId, productId, sizeId, priceCents })
      .execute(),
  );
}

/** Um grupo da grade com uma opção ativa, sem preço em nenhum tamanho. */
export async function insertGridOption(tenantId: string, gridId: string): Promise<string> {
  const groupId = newId();
  const itemId = newId();
  await inTenant(tenantId, async (tx) => {
    await tx
      .insertInto('menuOptionGroups')
      .values({ id: groupId, tenantId, name: 'Borda', minSelect: 0, maxSelect: 1, gridId })
      .execute();
    await tx
      .insertInto('menuOptionItems')
      .values({ id: itemId, tenantId, groupId, name: 'Catupiry' })
      .execute();
  });
  return itemId;
}

export async function linkIngredient(
  tenantId: string,
  productId: string,
  ingredientId: string,
): Promise<void> {
  await inTenant(tenantId, (tx) =>
    tx.insertInto('menuProductIngredients').values({ tenantId, productId, ingredientId }).execute(),
  );
}

export async function ingredientIdsOf(tenantId: string, productId: string): Promise<string[]> {
  const rows = await inTenant(tenantId, (tx) =>
    tx
      .selectFrom('menuProductIngredients')
      .select('ingredientId')
      .where('tenantId', '=', tenantId)
      .where('productId', '=', productId)
      .execute(),
  );
  return rows.map((row) => row.ingredientId);
}

export async function productExists(tenantId: string, productId: string): Promise<boolean> {
  const row = await inTenant(tenantId, (tx) =>
    tx
      .selectFrom('menuProducts')
      .select('id')
      .where('tenantId', '=', tenantId)
      .where('id', '=', productId)
      .executeTakeFirst(),
  );
  return row !== undefined;
}

/** Uma grade com dois tamanhos ativos, duas faixas, duas categorias e dois ingredientes, direto no banco. */
export async function seedMenu(tenantId: string): Promise<StaffMenu> {
  await inTenant(tenantId, async (tx) => {
    const gridId = newId();
    await repo.insertGrid(tx, { id: gridId, name: 'Pizza', sort: 0 });
    const sizeIds = [newId(), newId()];
    for (const [sort, id] of sizeIds.entries()) {
      await repo.insertSize(tx, { id, gridId, name: `Tam ${sort}`, sort, active: true });
    }
    for (const [sort, name] of ['Tradicional', 'Premium'].entries()) {
      const tier = await repo.insertTier(tx, { id: newId(), gridId, name, sort });
      await repo.replaceTierPrices(
        tx,
        tier,
        sizeIds.map((sizeId) => ({ sizeId, priceCents: 4000 + sort * 1000 })),
      );
    }
    await repo.insertCategory(tx, { id: newId(), name: 'Salgadas', gridId, sort: 0 });
    await repo.insertCategory(tx, { id: newId(), name: 'Bebidas', gridId: null, sort: 1 });
    await repo.insertIngredient(tx, { id: newId(), name: 'Catupiry' });
    await repo.insertIngredient(tx, { id: newId(), name: 'Bacon' });
  });
  return fullMenuOf(tenantId);
}
