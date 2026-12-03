// O catálogo público lido no tx de quem chama (pedidos/base-do-checkout: B7).
import { describe, expect, it } from 'vitest';
import { withTenant } from '../../../platform/db/with-tenant.js';
import { loadPublicPizzaCatalog } from '../index.js';
import { getCatalog, pizzaStore } from './fixtures.js';

describe('B7. loadPublicPizzaCatalog', () => {
  it('num withTenant, é igual ao corpo do GET /pizza/catalog', async () => {
    const { tenant, host } = await pizzaStore();

    const body = await (await getCatalog(host)).json();
    const loaded = await withTenant(
      { tenantId: tenant.id, accountId: null },
      loadPublicPizzaCatalog,
    );

    expect(JSON.parse(JSON.stringify(loaded))).toEqual(body);
    expect(loaded.flavors.length).toBeGreaterThan(0);
  });
});
