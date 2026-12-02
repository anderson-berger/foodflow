// Lojas de teste com produtos, gravados pela mesma função do dev:seed.
import { PublicProductCatalog } from '@foodflow/contracts';
import { createTenant } from '../../../../test/factories.js';
import { createTestApp } from '../../../../test/http.js';
import { tenantDomainsRepo } from '../../../platform/db/global-repos/tenant-domains.repo.js';
import { withTenant, type TenantTx } from '../../../platform/db/with-tenant.js';
import { DEMO_PRODUCT_SEED, seedProductCatalog, type ProductCatalogSeed } from '../index.js';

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
