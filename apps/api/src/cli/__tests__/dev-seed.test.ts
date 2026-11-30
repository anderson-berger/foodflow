// Os slugs do seed são fixos: num banco já usado ele pode não criar nada. As asserções
// olham o estado final, que é o mesmo nos dois casos.
import { describe, expect, it } from 'vitest';
import { password } from '../../platform/auth/password.js';
import { accountsRepo } from '../../platform/db/global-repos/accounts.repo.js';
import { tenantsRepo } from '../../platform/db/global-repos/tenants.repo.js';
import { withTenant } from '../../platform/db/with-tenant.js';
import { DEV_PASSWORD, devSeed } from '../dev-seed.js';

const env = { appEnv: 'test', storeBaseDomain: 'loja.localhost' } as const;

async function snapshot(slug: string) {
  const tenant = await tenantsRepo.findBySlug(slug);
  return withTenant({ tenantId: tenant!.id, accountId: null }, async (tx) => ({
    units: (await tx.selectFrom('units').select('name').execute()).map((u) => u.name),
    roles: (await tx.selectFrom('tenantMemberships').select('role').execute())
      .map((m) => m.role)
      .sort(),
    scoped: await tx
      .selectFrom('membershipUnits')
      .innerJoin('tenantMemberships', 'tenantMemberships.id', 'membershipUnits.membershipId')
      .innerJoin('units', 'units.id', 'membershipUnits.unitId')
      .select(['tenantMemberships.role', 'units.name'])
      .execute(),
    pizza: {
      sizes: (await tx.selectFrom('pizzaSizes').select('id').execute()).length,
      tiers: (await tx.selectFrom('priceTiers').select('id').execute()).length,
      flavors: (await tx.selectFrom('pizzaFlavors').select('id').execute()).length,
      items: (await tx.selectFrom('optionItems').select('id').execute()).length,
      settingsRule:
        (await tx.selectFrom('pizzaSettings').select('pricingRule').executeTakeFirst())
          ?.pricingRule ?? null,
    },
  }));
}

describe('dev:seed', () => {
  it('roda duas vezes seguidas sem erro e sem duplicar nada', async () => {
    await devSeed(env);
    await expect(devSeed(env)).resolves.toBe(false);

    await expect(snapshot('forno-alto')).resolves.toEqual({
      units: ['Matriz'],
      roles: ['attendant', 'courier', 'kitchen', 'manager', 'manager', 'owner'],
      scoped: [{ role: 'attendant', name: 'Matriz' }],
      pizza: { sizes: 4, tiers: 3, flavors: 8, items: 5, settingsRule: null },
    });
    await expect(snapshot('nonna-verde')).resolves.toEqual({
      units: ['Nonna Centro'],
      roles: ['manager', 'owner'],
      scoped: [],
      pizza: { sizes: 4, tiers: 3, flavors: 8, items: 5, settingsRule: 'average' },
    });
    const account = await accountsRepo.findByEmail('socio@foodflow.test');
    await expect(password.verify(DEV_PASSWORD, account!.passwordHash)).resolves.toBe(true);
  }, 30_000);

  it.each(['stage', 'prod'] as const)('recusa rodar com APP_ENV=%s', async (appEnv) => {
    await expect(devSeed({ ...env, appEnv })).rejects.toThrow('local ou test');
  });
});
