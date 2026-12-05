// Lojas de teste com catálogo, gravado pela mesma função do dev:seed.
import { PublicPizzaCatalog, type PizzaItemInput, type Role } from '@foodflow/contracts';
import { addMembership, createTenant } from '../../../../test/factories.js';
import { createTestApp, type TestAppOptions } from '../../../../test/http.js';
import { authApp, createLogin } from '../../../platform/auth/__tests__/helpers.js';
import { tenantDomainsRepo } from '../../../platform/db/global-repos/tenant-domains.repo.js';
import { withTenant } from '../../../platform/db/with-tenant.js';
import { DEMO_PIZZA_SEED, seedPizzaCatalog, type PizzaCatalogSeed } from '../index.js';
import { toStaffCatalog } from '../pizza-catalog.mapper.js';
import { loadFullCatalog } from '../pizza-catalog.repository.js';

/** `null` cria a loja sem catálogo. */
export async function pizzaStore(seed: PizzaCatalogSeed | null = DEMO_PIZZA_SEED) {
  const tenant = await createTenant();
  const host = `${tenant.slug}.loja.localhost`;
  await tenantDomainsRepo.insert({ host, tenantId: tenant.id, kind: 'platform' });
  if (seed) {
    await withTenant({ tenantId: tenant.id, accountId: null }, (tx) => seedPizzaCatalog(tx, seed));
  }
  return { tenant, host };
}

const base = (host: string) => `/api/public/stores/by-host/${host}/pizza`;

// Sem cookie e sem Origin: é o que um visitante manda.
export const getCatalog = (host: string) => createTestApp().app.request(`${base(host)}/catalog`);

export const postQuote = (host: string, body: unknown) =>
  createTestApp().app.request(`${base(host)}/quote`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });

export async function catalogOf(host: string): Promise<PublicPizzaCatalog> {
  return PublicPizzaCatalog.parse(await (await getCatalog(host)).json());
}

function idOf(list: { id: string; name: string }[], name: string): string {
  const found = list.find((entry) => entry.name === name);
  if (!found) throw new Error(`catalog without "${name}"`);
  return found.id;
}

interface Order {
  size?: string;
  flavors?: string[];
  options?: string[];
}

/** Monta o pedido por nome. O padrão é o pedido do Q2. */
export function orderOf(
  catalog: PublicPizzaCatalog,
  {
    size = 'Média',
    flavors = ['Calabresa', 'Quatro queijos'],
    options = ['Sem borda recheada'],
  }: Order = {},
): PizzaItemInput {
  const items = catalog.optionGroups.flatMap((group) => group.items);
  return {
    sizeId: idOf(catalog.sizes, size),
    fractions: flavors.map((name, position) => ({
      position,
      flavorId: idOf(catalog.flavors, name),
    })),
    options: options.map((name) => ({ itemId: idOf(items, name) })),
    quantity: 1,
  };
}

/** Resposta de erro sem o requestId, que muda a cada chamada. */
export async function errorOf(res: Response) {
  const { error } = (await res.json()) as {
    error: { code: string; message: string; details?: { path: string; issue: string }[] };
  };
  return { status: res.status, ...error };
}

// ── Admin ──────────────────────────────────────────────────────────

type App = ReturnType<typeof authApp>;

/** Cria um membro do tenant e devolve o cookie da sessão dele. */
export async function signInMember(app: App, tenantId: string, role: Role): Promise<string> {
  const account = await createLogin();
  await addMembership(tenantId, account.id, role);
  return app.signIn(account.email);
}

/** Tenant da fábrica, com o catálogo de demonstração, e um membro logado com o papel pedido. */
export async function staffSetup(
  role: Role = 'owner',
  seed: PizzaCatalogSeed | null = DEMO_PIZZA_SEED,
  options: TestAppOptions = {},
) {
  const app = authApp(options);
  const { tenant, host } = await pizzaStore(seed);
  const cookie = await signInMember(app, tenant.id, role);
  const send = (
    method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
    path: string,
    body?: unknown,
  ) => app.request(path, { method, cookie, ...(body === undefined ? {} : { body }) });
  return { app, tenantId: tenant.id, host, cookie, send };
}

/** O catálogo do admin lido do banco, para quem testa sem depender de catalog.read. */
export function fullCatalogOf(tenantId: string) {
  return withTenant({ tenantId, accountId: null }, async (tx) =>
    toStaffCatalog(await loadFullCatalog(tx)),
  );
}

/** Um preço igual em cada um dos tamanhos dados. */
export const pricesFor = (sizes: { id: string }[], priceCents = 5000) =>
  sizes.map((size) => ({ sizeId: size.id, priceCents }));
