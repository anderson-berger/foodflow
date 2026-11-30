// Dados de desenvolvimento: npm run dev:seed (só com APP_ENV local ou test).
// Senha de todas as contas: foodflow-dev-123
//
// forno-alto   dono@, gerente@, atendente@ (só a Matriz), cozinha@, entregador@forno-alto.test
// nonna-verde  dono@nonna-verde.test
// nos dois     socio@foodflow.test (gerente)
//
// Os dois recebem o cardápio de demonstração (spec 001, 7.1). O nonna-verde cobra a média
// das frações; o forno-alto usa os padrões.
import { DEMO_PIZZA_SEED, seedPizzaCatalog } from '../modules/pizza-catalog/index.js';
import { password } from '../platform/auth/password.js';
import { accountsRepo } from '../platform/db/global-repos/accounts.repo.js';
import { tenantsRepo } from '../platform/db/global-repos/tenants.repo.js';
import { withTenant } from '../platform/db/with-tenant.js';
import { newId } from '../platform/ids.js';
import type { CliEnv } from './env.js';
import { runIfMain } from './run.js';
import { createTenantWithOwner } from './tenant-create.js';

export const DEV_PASSWORD = 'foodflow-dev-123';

type StaffRole = 'manager' | 'attendant' | 'kitchen' | 'courier';

interface Member {
  email: string;
  name: string;
  role: StaffRole;
}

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
  },
  {
    slug: 'nonna-verde',
    name: 'Nonna Verde',
    unit: 'Nonna Centro',
    members: [SHARED],
    pizza: { ...DEMO_PIZZA_SEED, settings: { pricingRule: 'average' as const } },
  },
];

async function findOrCreateAccount({ email, name }: Member): Promise<string> {
  const existing = await accountsRepo.findByEmail(email);
  if (existing) return existing.id;
  const passwordHash = await password.hash(DEV_PASSWORD);
  return (await accountsRepo.insert({ id: newId(), email, name, passwordHash })).id;
}

async function seedTenant(seed: (typeof TENANTS)[number], storeBaseDomain: string): Promise<void> {
  const { tenantId } = await createTenantWithOwner({
    slug: seed.slug,
    name: seed.name,
    ownerEmail: `dono@${seed.slug}.test`,
    ownerName: `Dono ${seed.name}`,
    ownerPassword: () => Promise.resolve(DEV_PASSWORD),
    storeBaseDomain,
  });

  // Contas são globais: criadas antes de abrir a transação do tenant.
  const members: (Member & { accountId: string })[] = [];
  for (const member of seed.members) {
    members.push({ ...member, accountId: await findOrCreateAccount(member) });
  }

  await withTenant({ tenantId, accountId: null }, async (tx) => {
    const unitId = newId();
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

  await withTenant({ tenantId, accountId: null }, (tx) => seedPizzaCatalog(tx, seed.pizza));
}

/** Se o forno-alto já existir, não faz nada e devolve false. */
export async function devSeed(env: Pick<CliEnv, 'appEnv' | 'storeBaseDomain'>): Promise<boolean> {
  if (env.appEnv !== 'local' && env.appEnv !== 'test') {
    throw new Error(`O dev:seed só roda com APP_ENV local ou test (atual: ${env.appEnv}).`);
  }
  if (await tenantsRepo.findBySlug('forno-alto')) return false;
  for (const seed of TENANTS) await seedTenant(seed, env.storeBaseDomain);
  return true;
}

await runIfMain(import.meta.url, async (env) => {
  const created = await devSeed(env);
  process.stdout.write(
    created ? 'Dados de desenvolvimento criados.\n' : 'O forno-alto já existe: nada a fazer.\n',
  );
  process.stdout.write(`Senha das contas de desenvolvimento: ${DEV_PASSWORD}\n`);
});
