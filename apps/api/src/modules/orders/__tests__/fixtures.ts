// Cenários dos testes do pedido: a loja do forno-alto (seed de pizza, produto e funcionamento).
import { randomBytes, randomUUID } from 'node:crypto';
import type { DB } from '@foodflow/db';
import type { Selectable } from 'kysely';
import { createTenant, createUnitRaw } from '../../../../test/factories.js';
import { createTestApp, type TestAppOptions } from '../../../../test/http.js';
import { tenantDomainsRepo } from '../../../platform/db/global-repos/tenant-domains.repo.js';
import { withTenant, type TenantTx } from '../../../platform/db/with-tenant.js';
import {
  DEMO_PIZZA_SEED,
  loadPublicPizzaCatalog,
  seedPizzaCatalog,
} from '../../pizza-catalog/index.js';
import {
  DEMO_PRODUCT_SEED,
  loadPublicProductCatalog,
  seedProductCatalog,
} from '../../product-catalog/index.js';
import { DEMO_OPERATION, seedUnitOperation } from '../../units/index.js';

export const inTenant = <T>(tenantId: string, fn: (tx: TenantTx) => Promise<T>) =>
  withTenant({ tenantId, accountId: null }, fn);

export const newToken = (): string => randomBytes(32).toString('base64url');

/** Uma unidade nova no tenant, aberta 24 h, com a operação do forno-alto. */
export async function addUnit(tenantId: string, name = 'Matriz'): Promise<string> {
  const unitId = await createUnitRaw(tenantId, name);
  await inTenant(tenantId, (tx) => seedUnitOperation(tx, unitId, DEMO_OPERATION['forno-alto']));
  return unitId;
}

/** Tenant com pizza, produtos e uma unidade do forno-alto. */
export async function orderStore() {
  const tenant = await createTenant();
  const host = `${tenant.slug}.loja.localhost`;
  await tenantDomainsRepo.insert({ host, tenantId: tenant.id, kind: 'platform' });
  const { pizzas, products } = await inTenant(tenant.id, async (tx) => {
    await seedPizzaCatalog(tx, DEMO_PIZZA_SEED);
    await seedProductCatalog(tx, DEMO_PRODUCT_SEED);
    return {
      pizzas: await loadPublicPizzaCatalog(tx),
      products: await loadPublicProductCatalog(tx),
    };
  });
  const unitId = await addUnit(tenant.id);
  const neighborhoods = await inTenant(tenant.id, (tx) =>
    tx
      .selectFrom('unitNeighborhoods')
      .select(['id', 'name'])
      .where('unitId', '=', unitId)
      .execute(),
  );
  return { tenant, host, unitId, pizzas, products, neighborhoods };
}
export type OrderStore = Awaited<ReturnType<typeof orderStore>>;

const byName = <T extends { id: string; name: string }>(list: T[], name: string): T => {
  const found = list.find((entry) => entry.name === name);
  if (!found) throw new Error(`catalog without "${name}"`);
  return found;
};

export const neighborhoodId = (store: OrderStore, name: string): string =>
  byName(store.neighborhoods, name).id;

export const flavorId = (store: OrderStore, name: string): string =>
  byName(store.pizzas.flavors, name).id;

/** Meio a meio, tamanho Média, sem borda recheada. */
export function pizzaItem(store: OrderStore, flavors = ['Calabresa', 'Quatro queijos']) {
  const options = store.pizzas.optionGroups.flatMap((group) => group.items);
  return {
    kind: 'pizza' as const,
    input: {
      sizeId: byName(store.pizzas.sizes, 'Média').id,
      fractions: flavors.map((name, position) => ({ position, flavorId: flavorId(store, name) })),
      options: [{ itemId: byName(options, 'Sem borda recheada').id }],
      quantity: 1,
    },
  };
}

/** Coca-Cola lata 350 ml: R$ 6,00. */
export function colaItem(store: OrderStore) {
  const product = byName(
    store.products.categories.flatMap((category) => category.products),
    'Coca-Cola',
  );
  return {
    kind: 'product' as const,
    input: {
      productId: product.id,
      variantId: byName(product.variants, 'Lata 350 ml').id,
      options: [],
      quantity: 1,
    },
  };
}

/**
 * Corpo válido: a pizza meio a meio e o refrigerante, entrega no Jardim (R$ 6,00), Pix.
 * `expectedTotalCents` precisa ser o total certo; os testes que mudam o pedido o passam.
 */
export function validOrder(store: OrderStore, over: Record<string, unknown> = {}) {
  return {
    idempotencyKey: randomUUID(),
    trackingToken: newToken(),
    unitId: store.unitId,
    customer: { name: 'Maria Souza', phone: '11987654321' },
    fulfillment: {
      type: 'delivery',
      neighborhoodId: neighborhoodId(store, 'Jardim'),
      addressLine: 'Rua das Flores, 10',
      addressDetails: 'Apto 4',
    },
    payment: { method: 'pix' },
    items: [pizzaItem(store), colaItem(store)],
    expectedTotalCents: 0,
    ...over,
  };
}

const SECRET = 's3gredo';

/** Um IP novo por chamada: cada teste tem a própria cota do limite (20 por hora por IP). */
const randomIp = (): string => Array.from(randomBytes(4), (byte) => byte).join('.');

export interface PostOptions {
  origin?: string | null;
  /** O IP do cliente; sem ele, cada chamada usa um novo. */
  ip?: string;
  contentType?: string;
  app?: TestAppOptions;
}

/** O que a loja manda: Origin do próprio host e JSON. */
export async function postOrder(
  host: string,
  body: unknown,
  options: PostOptions = {},
): Promise<Response> {
  // Com o originSecret ligado, o IP vem do CloudFront-Viewer-Address (spec 000, 7.4).
  const { app } = createTestApp({
    ...options.app,
    config: { originSecret: SECRET, ...options.app?.config },
  });
  const origin = options.origin === undefined ? `https://${host}` : options.origin;
  return app.request(`/api/public/stores/by-host/${host}/orders`, {
    method: 'POST',
    headers: {
      'x-origin-secret': SECRET,
      'cloudfront-viewer-address': `${options.ip ?? randomIp()}:443`,
      'content-type': options.contentType ?? 'application/json',
      ...(origin === null ? {} : { origin }),
    },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

/**
 * Descobre o total certo mandando um pedido com total errado: o 422 devolve o total.
 * Assim os testes não repetem a conta dos preços do seed.
 */
export async function totalOf(store: OrderStore, body: Record<string, unknown>): Promise<number> {
  const res = await postOrder(store.host, { ...body, expectedTotalCents: 1 });
  const json = (await res.json()) as { error: { code: string; details?: { issue: string }[] } };
  if (json.error.code !== 'order_total_changed') {
    throw new Error(`esperava order_total_changed, veio ${json.error.code}`);
  }
  return Number(json.error.details![0]!.issue);
}

/** O corpo válido já com o total certo. */
export async function readyOrder(store: OrderStore, over: Record<string, unknown> = {}) {
  const body = validOrder(store, over);
  return { ...body, expectedTotalCents: await totalOf(store, body) };
}

export async function errorOf(res: Response) {
  const { error } = (await res.json()) as {
    error: { code: string; details?: { path: string; issue: string }[] };
  };
  return { status: res.status, ...error };
}

type OrderRow = Selectable<DB['orders']>;

export const ordersOf = (tenantId: string): Promise<OrderRow[]> =>
  inTenant(tenantId, (tx) => tx.selectFrom('orders').selectAll().orderBy('number').execute());

export const countersOf = (tenantId: string) =>
  inTenant(tenantId, (tx) => tx.selectFrom('unitOrderCounters').selectAll().execute());

export const eventsOfType = (
  tenantId: string,
  type: string,
): Promise<Selectable<DB['outboxEvents']>[]> =>
  inTenant(tenantId, (tx) =>
    tx
      .selectFrom('outboxEvents')
      .selectAll()
      .where('tenantId', '=', tenantId)
      .where('type', '=', type)
      .execute(),
  );
