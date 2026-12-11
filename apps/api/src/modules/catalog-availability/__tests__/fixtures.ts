// Uma loja com pizza e produtos, e um membro logado com o papel pedido.
// Só usa a API pública dos outros módulos (index.ts) e as rotas.
import {
  PublicPizzaCatalog,
  PublicProductCatalog,
  type AvailabilityTarget,
  type Role,
} from '@foodflow/contracts';
import { sql } from 'kysely';
import { addMembership, createTenant } from '../../../../test/factories.js';
import { createTestApp } from '../../../../test/http.js';
import { authApp, createLogin } from '../../../platform/auth/__tests__/helpers.js';
import { tenantDomainsRepo } from '../../../platform/db/global-repos/tenant-domains.repo.js';
import { withTenant } from '../../../platform/db/with-tenant.js';
import { DEMO_PIZZA_SEED, seedPizzaCatalog } from '../../pizza-catalog/index.js';
import {
  DEMO_PRODUCT_SEED,
  seedProductCatalog,
  type ProductCatalogSeed,
} from '../../product-catalog/index.js';

export async function availabilitySetup(
  role: Role = 'owner',
  productSeed: ProductCatalogSeed = DEMO_PRODUCT_SEED,
) {
  const app = authApp();
  const tenant = await createTenant();
  const host = `${tenant.slug}.loja.localhost`;
  await tenantDomainsRepo.insert({ host, tenantId: tenant.id, kind: 'platform' });
  await withTenant({ tenantId: tenant.id, accountId: null }, async (tx) => {
    await seedPizzaCatalog(tx, DEMO_PIZZA_SEED);
    await seedProductCatalog(tx, productSeed);
  });
  const account = await createLogin();
  await addMembership(tenant.id, account.id, role);
  const cookie = await app.signIn(account.email);
  const send = (method: 'GET' | 'PUT', path: string, body?: unknown) =>
    app.request(path, { method, cookie, ...(body === undefined ? {} : { body }) });
  return { app, tenantId: tenant.id, host, cookie, send };
}

export type AvailabilitySetup = Awaited<ReturnType<typeof availabilitySetup>>;

/** Sem cookie e sem Origin: é o que um visitante manda. */
const publicGet = (host: string, kind: 'pizza' | 'products') =>
  createTestApp().app.request(`/api/public/stores/by-host/${host}/${kind}/catalog`);

export async function publicCatalogs(host: string) {
  return {
    pizza: PublicPizzaCatalog.parse(await (await publicGet(host, 'pizza')).json()),
    products: PublicProductCatalog.parse(await (await publicGet(host, 'products')).json()),
  };
}

export const productCatalogOf = async (host: string) =>
  PublicProductCatalog.parse(await (await publicGet(host, 'products')).json());

/** Os cinco alvos do cardápio antigo (os do menu novo têm testes próprios). */
export type LegacyTarget = Exclude<AvailabilityTarget, `menu_${string}`>;

const TABLES: Record<LegacyTarget, { table: string; name: string }> = {
  pizza_flavor: { table: 'pizza_flavors', name: 'Calabresa' },
  pizza_option: { table: 'option_items', name: 'Bacon' },
  product: { table: 'products', name: 'Coca-Cola' },
  product_variant: { table: 'product_variants', name: 'Lata 350 ml' },
  product_option: { table: 'product_option_items', name: 'Chocolate' },
};

export const tableOf = (target: LegacyTarget) => TABLES[target].table;

/** O id de um registro do tenant, achado pelo nome direto no banco. */
export const idByName = (tenantId: string, table: string, name: string) =>
  withTenant({ tenantId, accountId: null }, async (tx) => {
    const { rows } = await sql<{ id: string }>`
      select id from ${sql.table(table)} where name = ${name} limit 1`.execute(tx);
    if (!rows[0]) throw new Error(`${table} without "${name}"`);
    return rows[0].id;
  });

/** Os ids dos cinco alvos do cardápio de demonstração. */
export async function targetIds(tenantId: string): Promise<Record<LegacyTarget, string>> {
  const entries = await Promise.all(
    Object.entries(TABLES).map(
      async ([target, { table, name }]) => [target, await idByName(tenantId, table, name)] as const,
    ),
  );
  return Object.fromEntries(entries) as Record<LegacyTarget, string>;
}

/** O esgotado do alvo no catálogo público (pizza ou produtos). */
export function soldOutInPublic(
  target: LegacyTarget,
  id: string,
  { pizza, products }: Awaited<ReturnType<typeof publicCatalogs>>,
): boolean | undefined {
  const productList = products.categories.flatMap((c) => c.products);
  switch (target) {
    case 'pizza_flavor':
      return pizza.flavors.find((f) => f.id === id)?.soldOut;
    case 'pizza_option':
      return pizza.optionGroups.flatMap((g) => g.items).find((i) => i.id === id)?.soldOut;
    case 'product':
      return productList.find((p) => p.id === id)?.soldOut;
    case 'product_variant':
      return productList.flatMap((p) => p.variants).find((v) => v.id === id)?.soldOut;
    case 'product_option':
      return products.optionGroups.flatMap((g) => g.items).find((i) => i.id === id)?.soldOut;
  }
}
