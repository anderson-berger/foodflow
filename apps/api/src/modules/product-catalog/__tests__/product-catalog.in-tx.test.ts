// O catálogo público lido no tx de quem chama (pedidos/base-do-checkout: B8).
import { describe, expect, it } from 'vitest';
import { withTenant } from '../../../platform/db/with-tenant.js';
import { loadPublicProductCatalog } from '../index.js';
import { getCatalog, productStore } from './fixtures.js';

describe('B8. loadPublicProductCatalog', () => {
  it('num withTenant, é igual ao corpo do GET /products/catalog', async () => {
    const { tenant, host } = await productStore();

    const body = await (await getCatalog(host)).json();
    const loaded = await withTenant(
      { tenantId: tenant.id, accountId: null },
      loadPublicProductCatalog,
    );

    expect(JSON.parse(JSON.stringify(loaded))).toEqual(body);
    expect(loaded.categories.length).toBeGreaterThan(0);
  });
});
