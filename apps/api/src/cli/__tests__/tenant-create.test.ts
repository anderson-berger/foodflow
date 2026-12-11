import { sql } from 'kysely';
import { describe, expect, it, vi } from 'vitest';
import { password } from '../../platform/auth/password.js';
import { accountsRepo } from '../../platform/db/global-repos/accounts.repo.js';
import { tenantDomainsRepo } from '../../platform/db/global-repos/tenant-domains.repo.js';
import { tenantsRepo } from '../../platform/db/global-repos/tenants.repo.js';
import { getDb } from '../../platform/db/kysely.js';
import { withTenant } from '../../platform/db/with-tenant.js';
import { newId } from '../../platform/ids.js';
import { createTenantFromCli, type NewTenant } from '../tenant-create.js';

const PASSWORD = 'senha-do-dono-1';

function input(overrides: Partial<NewTenant> = {}): NewTenant {
  const suffix = newId().slice(-12);
  return {
    slug: `cli-${suffix}`,
    name: 'Pizzaria da CLI',
    ownerEmail: `dono-${suffix}@foodflow.test`,
    ownerName: 'Dona da CLI',
    ownerPassword: () => Promise.resolve(PASSWORD),
    storeBaseDomain: 'loja.localhost',
    ...overrides,
  };
}

const memberships = (tenantId: string) =>
  withTenant({ tenantId, accountId: null }, (tx) =>
    tx.selectFrom('tenantMemberships').select(['id', 'accountId', 'role', 'status']).execute(),
  );

async function expectNothingWritten(data: NewTenant) {
  await expect(tenantsRepo.findBySlug(data.slug)).resolves.toBeUndefined();
  await expect(
    tenantDomainsRepo.findByHost(`${data.slug}.${data.storeBaseDomain}`),
  ).resolves.toBeUndefined();
  await expect(accountsRepo.findByEmail(data.ownerEmail)).resolves.toBeUndefined();
}

describe('tenant:create', () => {
  it('cria tenant, domínio, conta e membership de dono', async () => {
    const data = input();
    const created = await createTenantFromCli(data);

    expect(created).toMatchObject({
      host: `${data.slug}.loja.localhost`,
      reusedAccount: false,
    });
    await expect(tenantsRepo.findBySlug(data.slug)).resolves.toMatchObject({
      id: created.tenantId,
      name: data.name,
      status: 'active',
    });
    await expect(tenantDomainsRepo.findByHost(created.host)).resolves.toMatchObject({
      tenantId: created.tenantId,
      kind: 'platform',
    });
    const account = await accountsRepo.findByEmail(data.ownerEmail);
    expect(account).toMatchObject({ id: created.accountId, name: data.ownerName });
    await expect(password.verify(PASSWORD, account!.passwordHash)).resolves.toBe(true);
    await expect(memberships(created.tenantId)).resolves.toEqual([
      { id: created.membershipId, accountId: created.accountId, role: 'owner', status: 'active' },
    ]);
  });

  it('cria uma unidade com o nome do restaurante', async () => {
    const data = input({ name: 'Pizzaria Unica' });
    const created = await createTenantFromCli(data);
    const units = await withTenant({ tenantId: created.tenantId, accountId: null }, (tx) =>
      tx.selectFrom('units').select(['name', 'phone', 'addressLine']).execute(),
    );
    expect(units).toEqual([{ name: 'Pizzaria Unica', phone: null, addressLine: null }]);
  });

  it('grava o e-mail em minúsculas e sem espaços', async () => {
    const data = input();
    await createTenantFromCli({ ...data, ownerEmail: `  ${data.ownerEmail.toUpperCase()} ` });
    await expect(accountsRepo.findByEmail(data.ownerEmail)).resolves.toBeDefined();
  });

  it('e-mail existente reaproveita a conta, sem pedir nem mudar a senha', async () => {
    const first = input();
    const original = await createTenantFromCli(first);
    const before = await accountsRepo.findByEmail(first.ownerEmail);
    const ownerPassword = vi.fn(() => Promise.resolve('outra-senha-123'));

    const second = await createTenantFromCli(
      input({ ownerEmail: first.ownerEmail, ownerName: 'Outro Nome', ownerPassword }),
    );

    expect(second).toMatchObject({ accountId: original.accountId, reusedAccount: true });
    expect(ownerPassword).not.toHaveBeenCalled();
    await expect(accountsRepo.findByEmail(first.ownerEmail)).resolves.toEqual(before);
    await expect(memberships(second.tenantId)).resolves.toHaveLength(1);
  });

  it.each(['ab', 'Com-Maiuscula', '-comeca-com-hifen', 'tem espaco', 'a'.repeat(41)])(
    'slug inválido (%s) falha sem gravar nada',
    async (slug) => {
      const data = input({ slug });
      await expect(createTenantFromCli(data)).rejects.toThrow('slug');
      await expectNothingWritten(data);
    },
  );

  it('slug repetido falha sem gravar nada', async () => {
    const first = input();
    await createTenantFromCli(first);
    const second = input({ slug: first.slug, storeBaseDomain: 'outro.localhost' });

    await expect(createTenantFromCli(second)).rejects.toThrow('já está em uso');
    await expect(
      tenantDomainsRepo.findByHost(`${first.slug}.outro.localhost`),
    ).resolves.toBeUndefined();
    await expect(accountsRepo.findByEmail(second.ownerEmail)).resolves.toBeUndefined();
  });

  it('senha curta falha sem gravar nada', async () => {
    const data = input({ ownerPassword: () => Promise.resolve('curta') });
    await expect(createTenantFromCli(data)).rejects.toThrow('pelo menos 10');
    await expectNothingWritten(data);
  });

  it('host já ocupado desfaz o tenant e a conta', async () => {
    const other = await createTenantFromCli(input());
    const data = input();
    await sql`update tenant_domains set host = ${`${data.slug}.loja.localhost`}
              where host = ${other.host}`.execute(getDb());

    await expect(createTenantFromCli(data)).rejects.toThrow('já está em uso');
    await expect(tenantsRepo.findBySlug(data.slug)).resolves.toBeUndefined();
    await expect(accountsRepo.findByEmail(data.ownerEmail)).resolves.toBeUndefined();
  });
});
