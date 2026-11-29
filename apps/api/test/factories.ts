// Dados de teste, criados como foodflow_app. Cada teste cria os próprios tenants, sem limpeza.
import { accountsRepo, type Account } from '../src/platform/db/global-repos/accounts.repo.js';
import { tenantsRepo, type Tenant } from '../src/platform/db/global-repos/tenants.repo.js';
import { withTenant } from '../src/platform/db/with-tenant.js';
import { newId } from '../src/platform/ids.js';

// Os valores do check da tabela. A T06 traz o tipo Role em contracts.
type Role = 'owner' | 'manager' | 'attendant' | 'kitchen' | 'courier';

// O começo do UUIDv7 é o horário; o fim é a parte aleatória.
const unique = (id: string) => id.slice(-12);

export function createTenant(): Promise<Tenant> {
  const id = newId();
  return tenantsRepo.insert({ id, slug: `t-${unique(id)}`, name: `Tenant ${unique(id)}` });
}

export function createAccount(): Promise<Account> {
  const id = newId();
  return accountsRepo.insert({
    id,
    email: `${unique(id)}@foodflow.test`,
    name: `Conta ${unique(id)}`,
    // Não é um hash válido: quem testa login grava o próprio.
    passwordHash: 'sem-senha',
  });
}

/** Devolve o id da membership. */
export async function addMembership(
  tenantId: string,
  accountId: string,
  role: Role = 'owner',
): Promise<string> {
  const id = newId();
  await withTenant({ tenantId, accountId: null }, (tx) =>
    tx.insertInto('tenantMemberships').values({ id, tenantId, accountId, role }).execute(),
  );
  return id;
}

/** Insert direto, sem o módulo Unidades. Devolve o id da unidade. */
export async function createUnitRaw(tenantId: string, name = 'Matriz'): Promise<string> {
  const id = newId();
  await withTenant({ tenantId, accountId: null }, (tx) =>
    tx.insertInto('units').values({ id, tenantId, name }).execute(),
  );
  return id;
}
