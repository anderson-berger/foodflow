// Dados de desenvolvimento: npm run dev:seed (só com APP_ENV local ou test).
// Senha de todas as contas: foodflow-dev-123
//
// forno-alto   dono@, gerente@, atendente@ (só a Matriz), cozinha@, entregador@forno-alto.test
// nonna-verde  dono@nonna-verde.test
// nos dois     socio@foodflow.test (gerente)
// plataforma   operador@foodflow.test (operador, entra em http://127.0.0.1:9100)
//
// Os dois recebem o cardápio de demonstração (spec 001, 7.1), os produtos (spec 004, 12)
// e o funcionamento da unidade (spec 005, 12).
// O nonna-verde cobra a média das frações; o forno-alto usa os padrões.
import { DEMO_MENU_SEED, seedMenu } from '../modules/menu/index.js';
import { DEMO_PIZZA_SEED, seedPizzaCatalog } from '../modules/pizza-catalog/index.js';
import { DEMO_PRODUCT_SEED, seedProductCatalog } from '../modules/product-catalog/index.js';
import { DEMO_OPERATION, seedUnitOperation } from '../modules/units/index.js';
import { createTenant } from '../modules/platform-admin/index.js';
import { systemClock } from '../platform/clock.js';
import { DEFAULT_IMAGE_DIR, clearIncomingImages } from '../platform/images/disk-storage.js';
import { password } from '../platform/auth/password.js';
import { accountsRepo } from '../platform/db/global-repos/accounts.repo.js';
import { tenantsRepo } from '../platform/db/global-repos/tenants.repo.js';
import { withTenant } from '../platform/db/with-tenant.js';
import { newId } from '../platform/ids.js';
import type { CliEnv } from './env.js';
import { addOperator } from './platform-operator.js';
import { runIfMain } from './run.js';

export const DEV_PASSWORD = 'foodflow-dev-123';

type StaffRole = 'manager' | 'attendant' | 'kitchen' | 'courier';

interface Member {
  email: string;
  name: string;
  role: StaffRole;
}

export const DEV_OPERATOR = { email: 'operador@foodflow.test', name: 'Operadora' };

const SHARED: Member = { email: 'socio@foodflow.test', name: 'Sócio', role: 'manager' };

const TENANTS = [
  {
    slug: 'forno-alto',
    name: 'Forno Alto',
    unit: 'Matriz',
    members: [
      { email: 'gerente@forno-alto.test', name: 'Gerente', role: 'manager' },
      { email: 'atendente@forno-alto.test', name: 'Atendente', role: 'attendant' },
      { email: 'cozinha@forno-alto.test', name: 'Cozinha', role: 'kitchen' },
      { email: 'entregador@forno-alto.test', name: 'Entregador', role: 'courier' },
      SHARED,
    ] satisfies Member[],
    pizza: DEMO_PIZZA_SEED,
    products: DEMO_PRODUCT_SEED,
    menu: DEMO_MENU_SEED,
    operation: DEMO_OPERATION['forno-alto'],
  },
  {
    slug: 'nonna-verde',
    name: 'Nonna Verde',
    unit: 'Nonna Centro',
    members: [SHARED],
    pizza: { ...DEMO_PIZZA_SEED, settings: { pricingRule: 'average' as const } },
    products: DEMO_PRODUCT_SEED,
    // Como no cardápio de pizza antigo, o nonna-verde cobra a média das partes.
    menu: {
      ...DEMO_MENU_SEED,
      grids: DEMO_MENU_SEED.grids.map((grid) => ({ ...grid, pricingRule: 'average' as const })),
    },
    operation: DEMO_OPERATION['nonna-verde'],
  },
];

async function findOrCreateAccount({ email, name }: Member): Promise<string> {
  const existing = await accountsRepo.findByEmail(email);
  if (existing) return existing.id;
  const passwordHash = await password.hash(DEV_PASSWORD);
  return (await accountsRepo.insert({ id: newId(), email, name, passwordHash })).id;
}

async function seedTenant(
  seed: (typeof TENANTS)[number],
  env: Pick<CliEnv, 'appEnv' | 'storeBaseDomain'>,
): Promise<void> {
  const { tenant } = await createTenant(
    {
      slug: seed.slug,
      name: seed.name,
      plan: null,
      storeModel: 'standard',
      notes: null,
      ownerEmail: `dono@${seed.slug}.test`,
      ownerName: `Dono ${seed.name}`,
      operatorAccountId: null,
      ownerPassword: () => Promise.resolve(DEV_PASSWORD),
    },
    { clock: systemClock, storeBaseDomain: env.storeBaseDomain, adminUrl: null, env: env.appEnv },
  );
  const tenantId = tenant.id;

  // Contas são globais: criadas antes de abrir a transação do tenant.
  const members: (Member & { accountId: string })[] = [];
  for (const member of seed.members) {
    members.push({ ...member, accountId: await findOrCreateAccount(member) });
  }

  const unitId = newId();
  await withTenant({ tenantId, accountId: null }, async (tx) => {
    // Insert direto: o módulo Unidades só existe na T08.
    await tx.insertInto('units').values({ id: unitId, tenantId, name: seed.unit }).execute();
    for (const { accountId, role } of members) {
      const membershipId = newId();
      await tx
        .insertInto('tenantMemberships')
        .values({ id: membershipId, tenantId, accountId, role })
        .execute();
      if (role === 'attendant') {
        await tx.insertInto('membershipUnits').values({ tenantId, membershipId, unitId }).execute();
      }
    }
  });

  await withTenant({ tenantId, accountId: null }, async (tx) => {
    await seedPizzaCatalog(tx, seed.pizza);
    await seedProductCatalog(tx, seed.products);
    await seedMenu(tx, seed.menu);
    await seedUnitOperation(tx, unitId, seed.operation);
  });
}

/** Banco antigo: grava o que falta (produtos e funcionamento) nos tenants que já existem. */
async function seedMissing(): Promise<boolean> {
  let wrote = false;
  for (const seed of TENANTS) {
    const tenant = await tenantsRepo.findBySlug(seed.slug);
    if (!tenant) continue;
    const seeded = await withTenant({ tenantId: tenant.id, accountId: null }, async (tx) => {
      const products = await seedProductCatalog(tx, seed.products);
      const menu = await seedMenu(tx, seed.menu);
      const unit = await tx
        .selectFrom('units')
        .select('id')
        .where('tenantId', '=', tenant.id)
        .orderBy('createdAt')
        .orderBy('id')
        .executeTakeFirst();
      const operation = unit ? await seedUnitOperation(tx, unit.id, seed.operation) : false;
      return products || menu || operation;
    });
    wrote ||= seeded;
  }
  return wrote;
}

/** O operador da plataforma em dev. Devolve true se gravou alguma coisa. */
async function seedOperator(): Promise<boolean> {
  const added = await addOperator({
    ...DEV_OPERATOR,
    password: () => Promise.resolve(DEV_PASSWORD),
  });
  return !added.alreadyActive;
}

export type DevSeedResult = 'created' | 'missing' | 'nothing';

/** Se o forno-alto já existir, só grava o que falta (produtos, funcionamento e operador). */
export async function runDevSeed(
  env: Pick<CliEnv, 'appEnv' | 'storeBaseDomain'>,
): Promise<DevSeedResult> {
  if (env.appEnv !== 'local' && env.appEnv !== 'test') {
    throw new Error(`O dev:seed só roda com APP_ENV local ou test (atual: ${env.appEnv}).`);
  }
  if (await tenantsRepo.findBySlug('forno-alto')) {
    const missing = await seedMissing();
    const operator = await seedOperator();
    return missing || operator ? 'missing' : 'nothing';
  }
  for (const seed of TENANTS) await seedTenant(seed, env);
  await seedOperator();
  return 'created';
}

/** Devolve true se gravou alguma coisa. */
export async function devSeed(env: Pick<CliEnv, 'appEnv' | 'storeBaseDomain'>): Promise<boolean> {
  return (await runDevSeed(env)) !== 'nothing';
}

await runIfMain(import.meta.url, async (env) => {
  const messages = {
    created: 'Dados de desenvolvimento criados.',
    missing: 'O forno-alto já existe: só o que faltava foi gravado.',
    nothing: 'O forno-alto já existe: nada a fazer.',
  };
  const result = await runDevSeed(env);
  await clearIncomingImages(process.env.IMAGE_DISK_DIR ?? DEFAULT_IMAGE_DIR);
  process.stdout.write(`${messages[result]}\n`);
  process.stdout.write(`Senha das contas de desenvolvimento: ${DEV_PASSWORD}\n`);
});
