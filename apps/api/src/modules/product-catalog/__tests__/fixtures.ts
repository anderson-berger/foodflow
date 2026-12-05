// Lojas de teste com produtos, gravados pela mesma função do dev:seed.
import { PublicProductCatalog, type Role, type StaffProductCatalog } from '@foodflow/contracts';
import { addMembership, createTenant } from '../../../../test/factories.js';
import { createTestApp, type TestAppOptions } from '../../../../test/http.js';
import { authApp, createLogin } from '../../../platform/auth/__tests__/helpers.js';
import { tenantDomainsRepo } from '../../../platform/db/global-repos/tenant-domains.repo.js';
import { withTenant, type TenantTx } from '../../../platform/db/with-tenant.js';
import { DEMO_PRODUCT_SEED, seedProductCatalog, type ProductCatalogSeed } from '../index.js';
import { toStaffProductCatalog } from '../product-catalog.mapper.js';
import { loadFullProductCatalog } from '../product-catalog.repository.js';

/** `null` cria a loja sem produtos. */
export async function productStore(seed: ProductCatalogSeed | null = DEMO_PRODUCT_SEED) {
  const tenant = await createTenant();
  const host = `${tenant.slug}.loja.localhost`;
  await tenantDomainsRepo.insert({ host, tenantId: tenant.id, kind: 'platform' });
  if (seed) {
    await inTenant(tenant.id, (tx) => seedProductCatalog(tx, seed));
  }
  return { tenant, host };
}

export const inTenant = <T>(tenantId: string, fn: (tx: TenantTx) => Promise<T>) =>
  withTenant({ tenantId, accountId: null }, fn);

const base = (host: string) => `/api/public/stores/by-host/${host}/products`;

// Sem cookie e sem Origin: é o que um visitante manda.
export const getCatalog = (host: string) => createTestApp().app.request(`${base(host)}/catalog`);

export const postQuote = (host: string, body: unknown) =>
  createTestApp().app.request(`${base(host)}/quote`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });

export async function catalogOf(host: string): Promise<PublicProductCatalog> {
  return PublicProductCatalog.parse(await (await getCatalog(host)).json());
}

/** Resposta de erro sem o requestId, que muda a cada chamada. */
export async function errorOf(res: Response) {
  const { error } = (await res.json()) as {
    error: { code: string; message: string; details?: { path: string; issue: string }[] };
  };
  return { status: res.status, ...error };
}

/** Acha pelo nome em qualquer lugar do catálogo. */
export function productOf(catalog: PublicProductCatalog, name: string) {
  const found = catalog.categories.flatMap((c) => c.products).find((p) => p.name === name);
  if (!found) throw new Error(`catalog without product "${name}"`);
  return found;
}

export function optionOf(catalog: PublicProductCatalog, name: string) {
  const found = catalog.optionGroups.flatMap((g) => g.items).find((i) => i.name === name);
  if (!found) throw new Error(`catalog without option "${name}"`);
  return found;
}

// ── Admin ──────────────────────────────────────────────────────────

/** Cria um membro do tenant e devolve o cookie da sessão dele. */
async function signInMember(
  app: ReturnType<typeof authApp>,
  tenantId: string,
  role: Role,
): Promise<string> {
  const account = await createLogin();
  await addMembership(tenantId, account.id, role);
  return app.signIn(account.email);
}

/** Tenant da fábrica, com o cardápio de demonstração, e um membro logado com o papel pedido. */
export async function productStaffSetup(
  role: Role = 'owner',
  seed: ProductCatalogSeed | null = DEMO_PRODUCT_SEED,
  options: TestAppOptions = {},
) {
  const app = authApp(options);
  const { tenant, host } = await productStore(seed);
  const cookie = await signInMember(app, tenant.id, role);
  const send = (
    method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
    path: string,
    body?: unknown,
  ) => app.request(path, { method, cookie, ...(body === undefined ? {} : { body }) });
  return { app, tenantId: tenant.id, host, cookie, send };
}

export type ProductSend = Awaited<ReturnType<typeof productStaffSetup>>['send'];

/** O catálogo do admin lido do banco, para quem testa sem depender de catalog.read. */
export function fullProductCatalogOf(tenantId: string): Promise<StaffProductCatalog> {
  return inTenant(tenantId, async (tx) => toStaffProductCatalog(await loadFullProductCatalog(tx)));
}

/** Acha pelo nome no catálogo do admin. */
export function staffProductOf(catalog: StaffProductCatalog, name: string) {
  const found = catalog.products.find((p) => p.name === name);
  if (!found) throw new Error(`staff catalog without product "${name}"`);
  return found;
}

export function staffCategoryOf(catalog: StaffProductCatalog, name: string) {
  const found = catalog.categories.find((c) => c.name === name);
  if (!found) throw new Error(`staff catalog without category "${name}"`);
  return found;
}
