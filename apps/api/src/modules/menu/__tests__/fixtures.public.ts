// Lojas de teste com o cardápio novo, gravado pela mesma função do dev:seed.
import { PublicMenu } from '@foodflow/contracts';
import { createTenant } from '../../../../test/factories.js';
import { createTestApp } from '../../../../test/http.js';
import { tenantDomainsRepo } from '../../../platform/db/global-repos/tenant-domains.repo.js';
import { withTenant, type TenantTx } from '../../../platform/db/with-tenant.js';
import { DEMO_MENU_SEED, seedMenu, type MenuSeed } from '../index.js';

export const inTenant = <T>(tenantId: string, fn: (tx: TenantTx) => Promise<T>) =>
  withTenant({ tenantId, accountId: null }, fn);

/** `null` cria a loja sem cardápio. */
export async function menuStore(seed: MenuSeed | null = DEMO_MENU_SEED) {
  const tenant = await createTenant();
  const host = `${tenant.slug}.loja.localhost`;
  await tenantDomainsRepo.insert({ host, tenantId: tenant.id, kind: 'platform' });
  if (seed) await inTenant(tenant.id, (tx) => seedMenu(tx, seed));
  return { tenant, host };
}

const base = (host: string) => `/api/public/stores/by-host/${host}/menu`;

// Sem cookie e sem Origin: é o que um visitante manda.
export const getMenu = (host: string) => createTestApp().app.request(base(host));

export const postQuote = (host: string, body: unknown) =>
  createTestApp().app.request(`${base(host)}/quote`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });

export async function menuOf(host: string): Promise<PublicMenu> {
  return PublicMenu.parse(await (await getMenu(host)).json());
}

/** Resposta de erro sem o requestId, que muda a cada chamada. */
export async function errorOf(res: Response) {
  const { error } = (await res.json()) as {
    error: { code: string; message: string; details?: { path: string; issue: string }[] };
  };
  return { status: res.status, ...error };
}

export function productOf(menu: PublicMenu, name: string) {
  const found = menu.categories.flatMap((c) => c.products).find((p) => p.name === name);
  if (!found) throw new Error(`menu without product "${name}"`);
  return found;
}

export function sizeOf(menu: PublicMenu, name: string) {
  const found = menu.grids.flatMap((g) => g.sizes).find((s) => s.name === name);
  if (!found) throw new Error(`menu without size "${name}"`);
  return found;
}

export function optionOf(menu: PublicMenu, name: string) {
  const found = menu.optionGroups.flatMap((g) => g.items).find((i) => i.name === name);
  if (!found) throw new Error(`menu without option "${name}"`);
  return found;
}

/** Item de grade: um produto por parte, na ordem dada. */
export function sizedItem(
  menu: PublicMenu,
  size: string,
  products: string[],
  options: string[] = [],
) {
  return {
    kind: 'sized' as const,
    sizeId: sizeOf(menu, size).id,
    parts: products.map((name, position) => ({ position, productId: productOf(menu, name).id })),
    options: options.map((name) => ({ itemId: optionOf(menu, name).id })),
    quantity: 1,
  };
}

/** Item de variação pelo nome do produto e da variação. */
export function variantItem(
  menu: PublicMenu,
  product: string,
  variant: string,
  options: string[] = [],
) {
  const found = productOf(menu, product);
  const chosen = found.variants.find((v) => v.name === variant);
  if (!chosen) throw new Error(`product "${product}" without variant "${variant}"`);
  return {
    kind: 'variant' as const,
    productId: found.id,
    variantId: chosen.id,
    options: options.map((name) => ({ itemId: optionOf(menu, name).id })),
    quantity: 1,
  };
}
