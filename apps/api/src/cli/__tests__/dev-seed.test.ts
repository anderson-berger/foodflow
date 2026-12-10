// Os slugs do seed são fixos: se já existirem, ele não cria nada. As asserções olham o
// estado final, que é o mesmo nos dois casos.
import { UnitOperation } from '@foodflow/contracts';
import { describe, expect, it } from 'vitest';
import { authApp } from '../../platform/auth/__tests__/helpers.js';
import { operatorsRepo } from '../../platform/auth/operators.repo.js';
import { password } from '../../platform/auth/password.js';
import { accountsRepo } from '../../platform/db/global-repos/accounts.repo.js';
import { tenantsRepo } from '../../platform/db/global-repos/tenants.repo.js';
import { withTenant } from '../../platform/db/with-tenant.js';
import { DEV_OPERATOR, DEV_PASSWORD, devSeed } from '../dev-seed.js';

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

  it('cria o operador da plataforma; num banco antigo, grava só ele', async () => {
    await devSeed(env);
    const operator = await accountsRepo.findByEmail(DEV_OPERATOR.email);
    await expect(operatorsRepo.isActive(operator!.id)).resolves.toBe(true);
    await expect(password.verify(DEV_PASSWORD, operator!.passwordHash)).resolves.toBe(true);

    // Banco de antes do operador: o forno-alto existe e o operador não.
    await operatorsRepo.revoke(operator!.id, new Date());
    await expect(devSeed(env)).resolves.toBe(true);
    await expect(operatorsRepo.isActive(operator!.id)).resolves.toBe(true);
    await expect(devSeed(env)).resolves.toBe(false);
  }, 30_000);

  it.each(['stage', 'prod'] as const)('recusa rodar com APP_ENV=%s', async (appEnv) => {
    await expect(devSeed({ ...env, appEnv })).rejects.toThrow('local ou test');
  });
});

/** Produtos e categorias do tenant (o RLS filtra). */
const productCounts = (tenantId: string) =>
  withTenant({ tenantId, accountId: null }, async (tx) => ({
    productCategories: (await tx.selectFrom('productCategories').select('id').execute()).length,
    products: (await tx.selectFrom('products').select('id').execute()).length,
    productVariants: (await tx.selectFrom('productVariants').select('id').execute()).length,
  }));

describe('dev:seed com o forno-alto já existente (T03, S3)', () => {
  it('S3: grava os produtos nos dois tenants que não os têm; a segunda chamada não grava nada', async () => {
    await devSeed(env);
    const tenants = await Promise.all(
      ['forno-alto', 'nonna-verde'].map(async (slug) => (await tenantsRepo.findBySlug(slug))!.id),
    );
    // Simula o banco antigo: tira os produtos dos dois (as tabelas não têm FK de entrada).
    for (const id of tenants) {
      await withTenant({ tenantId: id, accountId: null }, async (tx) => {
        await tx.deleteFrom('productOptionGroupLinks').execute();
        await tx.deleteFrom('productOptionItems').execute();
        await tx.deleteFrom('productVariants').execute();
        await tx.deleteFrom('products').execute();
        await tx.deleteFrom('productOptionGroups').execute();
        await tx.deleteFrom('productCategories').execute();
      });
    }

    await expect(devSeed(env)).resolves.toBe(true);

    for (const id of tenants) {
      await expect(productCounts(id)).resolves.toMatchObject({
        productCategories: 2,
        products: 3,
        productVariants: 5,
      });
    }
    await expect(devSeed(env)).resolves.toBe(false);
    for (const id of tenants) {
      await expect(productCounts(id)).resolves.toMatchObject({ productCategories: 2, products: 3 });
    }
  }, 30_000);
});

const operationCounts = (tenantId: string) =>
  withTenant({ tenantId, accountId: null }, async (tx) => ({
    settings: (await tx.selectFrom('unitSettings').select('unitId').execute()).length,
    shifts: (await tx.selectFrom('unitShifts').select('id').execute()).length,
    neighborhoods: (await tx.selectFrom('unitNeighborhoods').select('id').execute()).length,
  }));

describe('dev:seed com o forno-alto já existente, sem funcionamento (005/T04)', () => {
  it('grava nos dois tenants; a segunda chamada não grava; o GET /operation mostra o forno-alto', async () => {
    await devSeed(env);
    const tenants = await Promise.all(
      ['forno-alto', 'nonna-verde'].map(async (slug) => (await tenantsRepo.findBySlug(slug))!.id),
    );
    // Simula o banco antigo: tira o funcionamento dos dois.
    for (const id of tenants) {
      await withTenant({ tenantId: id, accountId: null }, async (tx) => {
        await tx.deleteFrom('unitNeighborhoods').execute();
        await tx.deleteFrom('unitShifts').execute();
        await tx.deleteFrom('unitSettings').execute();
      });
    }

    await expect(devSeed(env)).resolves.toBe(true);

    await expect(operationCounts(tenants[0]!)).resolves.toEqual({
      settings: 1,
      shifts: 7,
      neighborhoods: 3,
    });
    await expect(operationCounts(tenants[1]!)).resolves.toEqual({
      settings: 1,
      shifts: 6,
      neighborhoods: 0,
    });
    await expect(devSeed(env)).resolves.toBe(false);
    await expect(operationCounts(tenants[0]!)).resolves.toMatchObject({
      settings: 1,
      neighborhoods: 3,
    });

    const app = authApp();
    const login = await app.login('dono@forno-alto.test', DEV_PASSWORD);
    expect(login.status).toBe(200);
    const cookie = login.headers.get('set-cookie')!.split(';')[0]!;
    const units = await withTenant({ tenantId: tenants[0]!, accountId: null }, (tx) =>
      tx.selectFrom('units').select('id').execute(),
    );
    const res = await app.request(`/staff/units/${units[0]!.id}/operation`, { cookie });
    expect(res.status).toBe(200);
    const operation = UnitOperation.parse(await res.json());
    expect(operation.neighborhoods.map((n) => [n.name, n.feeCents])).toEqual([
      ['Centro', 300],
      ['Jardim', 600],
      ['Vila Nova', 900],
    ]);
    expect(operation.settings).toMatchObject({
      deliveryMode: 'neighborhoods',
      pickupEnabled: true,
      minOrderCents: 2000,
      deliveryMinutes: { min: 45, max: 70 },
      pickupMinutes: { min: 20, max: 30 },
      payments: { cash: true, pix: true, credit: true, debit: true, mealVoucher: true },
      pix: { key: '123e4567-e12b-12d1-a456-426655440000', merchantName: 'Forno Alto' },
    });
  });
});
