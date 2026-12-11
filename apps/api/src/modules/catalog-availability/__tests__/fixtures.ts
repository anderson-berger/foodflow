// Uma loja com o cardápio novo e um membro logado com o papel pedido.
// Só usa a API pública dos outros módulos (index.ts) e as rotas.
import type { Role } from '@foodflow/contracts';
import { sql } from 'kysely';
import { addMembership, createTenant } from '../../../../test/factories.js';
import { authApp, createLogin } from '../../../platform/auth/__tests__/helpers.js';
import { tenantDomainsRepo } from '../../../platform/db/global-repos/tenant-domains.repo.js';
import { withTenant } from '../../../platform/db/with-tenant.js';
import { DEMO_MENU_SEED, seedMenu } from '../../menu/index.js';

export async function availabilitySetup(role: Role = 'owner') {
  const app = authApp();
  const tenant = await createTenant();
  const host = `${tenant.slug}.loja.localhost`;
  await tenantDomainsRepo.insert({ host, tenantId: tenant.id, kind: 'platform' });
  await withTenant({ tenantId: tenant.id, accountId: null }, (tx) => seedMenu(tx, DEMO_MENU_SEED));
  const account = await createLogin();
  await addMembership(tenant.id, account.id, role);
  const cookie = await app.signIn(account.email);
  const send = (method: 'GET' | 'PUT', path: string, body?: unknown) =>
    app.request(path, { method, cookie, ...(body === undefined ? {} : { body }) });
  return { app, tenantId: tenant.id, host, cookie, send };
}

export type AvailabilitySetup = Awaited<ReturnType<typeof availabilitySetup>>;

const one = (tenantId: string, query: ReturnType<typeof sql<{ id: string }>>) =>
  withTenant({ tenantId, accountId: null }, async (tx) => {
    const { rows } = await query.execute(tx);
    if (!rows[0]) throw new Error('registro não achado no seed');
    return rows[0].id;
  });

/** Os ids do cardápio de demonstração: Coca-Cola, a 2 L dela, o adicional Chocolate e a opção de combo da 2 L. */
export async function menuIds(tenantId: string) {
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
