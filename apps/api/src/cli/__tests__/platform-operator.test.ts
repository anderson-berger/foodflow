import { sql } from 'kysely';
import { describe, expect, it } from 'vitest';
import { addMembership, createTenant } from '../../../test/factories.js';
import {
  authApp,
  createLogin,
  PASSWORD as LOGIN_PASSWORD,
  randomIp,
} from '../../platform/auth/__tests__/helpers.js';
import { withTenant } from '../../platform/db/with-tenant.js';
import { password } from '../../platform/auth/password.js';
import { operatorsRepo } from '../../platform/auth/operators.repo.js';
import { accountsRepo } from '../../platform/db/global-repos/accounts.repo.js';
import { getDb } from '../../platform/db/kysely.js';
import { newId } from '../../platform/ids.js';
import { addOperator, revokeOperator } from '../platform-operator.js';

const PASSWORD = 'senha-do-operador-1';

function input(overrides: Partial<Parameters<typeof addOperator>[0]> = {}) {
  const suffix = newId().slice(-12);
  return {
    email: `op-${suffix}@foodflow.test`,
    name: 'Operadora',
    password: () => Promise.resolve(PASSWORD),
    ...overrides,
  };
}

const row = (accountId: string) =>
  getDb()
    .selectFrom('platformOperators')
    .selectAll()
    .where('accountId', '=', accountId)
    .executeTakeFirst();

describe('platform:operator-add', () => {
  it('conta nova: cria a conta com a senha e o operador ativo', async () => {
    const data = input();
    const added = await addOperator(data);

    expect(added).toMatchObject({ reusedAccount: false, alreadyActive: false });
    const account = await accountsRepo.findByEmail(data.email);
    expect(account).toMatchObject({ id: added.accountId, name: data.name });
    await expect(password.verify(PASSWORD, account!.passwordHash)).resolves.toBe(true);
    await expect(operatorsRepo.isActive(added.accountId)).resolves.toBe(true);
  });

  it('conta nova com senha fora de 10 a 200 caracteres: erro e nada gravado', async () => {
    const data = input({ password: () => Promise.resolve('curta') });
    await expect(addOperator(data)).rejects.toThrow(/10 a 200/);
    await expect(accountsRepo.findByEmail(data.email)).resolves.toBeUndefined();
  });

  it('conta existente: reaproveita, sem mudar senha nem nome, e não pede a senha', async () => {
    const data = input();
    const first = await addOperator(data);
    await operatorsRepo.revoke(first.accountId, new Date());
    const before = await accountsRepo.findByEmail(data.email);

    const second = await addOperator({
      ...data,
      name: 'Outro nome',
      password: () => Promise.reject(new Error('não devia pedir a senha')),
    });

    expect(second).toMatchObject({ accountId: first.accountId, reusedAccount: true });
    const after = await accountsRepo.findByEmail(data.email);
    expect(after!.passwordHash).toBe(before!.passwordHash);
    expect(after!.name).toBe(data.name);
  });

  it('operador revogado volta a ativo', async () => {
    const data = input();
    const { accountId } = await addOperator(data);
    await operatorsRepo.revoke(accountId, new Date());
    expect((await row(accountId))!.revokedAt).not.toBeNull();

    const again = await addOperator(data);

    expect(again.alreadyActive).toBe(false);
    expect((await row(accountId))!.revokedAt).toBeNull();
  });

  it('já ativo: informa e não muda nada', async () => {
    const data = input();
    await addOperator(data);
    await expect(addOperator(data)).resolves.toMatchObject({ alreadyActive: true });
  });
});

describe('platform:operator-revoke', () => {
  it('grava revoked_at e mantém a linha', async () => {
    const data = input();
    const { accountId } = await addOperator(data);
    const now = new Date('2027-01-03T12:00:00Z');

    await revokeOperator(data.email, now);

    expect((await row(accountId))!.revokedAt).toEqual(now);
  });

  it('e-mail sem operador ativo: erro', async () => {
    await expect(revokeOperator(`nao-existe-${newId().slice(-12)}@foodflow.test`)).rejects.toThrow(
      /Não há operador ativo/,
    );
    const data = input();
    await addOperator(data);
    await revokeOperator(data.email);
    await expect(revokeOperator(data.email)).rejects.toThrow(/Não há operador ativo/);
  });
});

describe('platform:operator-revoke desliga o suporte (A6)', () => {
  const membershipStatus = (tenantId: string, accountId: string) =>
    withTenant({ tenantId, accountId: null }, async (tx) =>
      (
        await tx
          .selectFrom('tenantMemberships')
          .select('status')
          .where('tenantId', '=', tenantId)
          .where('accountId', '=', accountId)
          .where('role', '=', 'support')
          .execute()
      ).map((r) => r.status),
    );
  const audit = (accountId: string) =>
    getDb()
      .selectFrom('platformAudit')
      .select(['action', 'tenantId', 'details'])
      .where('operatorAccountId', '=', accountId)
      .orderBy('tenantId')
      .execute();

  it('suporte ativo em dois restaurantes, um suspenso: desliga os dois, audita e revoga', async () => {
    const data = input();
    const { accountId } = await addOperator(data);
    const a = await createTenant();
    const b = await createTenant();
    await addMembership(a.id, accountId, 'support');
    await addMembership(b.id, accountId, 'support');
    await sql`update tenants set status = 'suspended' where id = ${b.id}`.execute(getDb());

    const revoked = await revokeOperator(data.email);

    expect(revoked).toEqual({ accountId, supportDisabled: 2 });
    expect(await membershipStatus(a.id, accountId)).toEqual(['disabled']);
    expect(await membershipStatus(b.id, accountId)).toEqual(['disabled']);
    const rows = await audit(accountId);
    expect(rows.map((r) => [r.action, r.tenantId, r.details])).toEqual(
      [a.id, b.id].sort().map((id) => ['support.leave', id, { reason: 'operator.revoke' }]),
    );
    expect((await row(accountId))!.revokedAt).not.toBeNull();
  });

  it('sem suporte ativo: só revoga, saída 0 e nenhuma auditoria', async () => {
    const data = input();
    const { accountId } = await addOperator(data);
    const tenant = await createTenant();
    await addMembership(tenant.id, accountId, 'support');
    await withTenant({ tenantId: tenant.id, accountId: null }, (tx) =>
      tx.updateTable('tenantMemberships').set({ status: 'disabled' }).execute(),
    );

    const revoked = await revokeOperator(data.email);

    expect(revoked.supportDisabled).toBe(0);
    expect(await audit(accountId)).toEqual([]);
    expect((await row(accountId))!.revokedAt).not.toBeNull();
  });

  it('quem não é operador ativo: o erro de hoje e nenhum vínculo muda', async () => {
    const data = input();
    const { accountId } = await addOperator(data);
    const tenant = await createTenant();
    await addMembership(tenant.id, accountId, 'support');
    await operatorsRepo.revoke(accountId, new Date());

    await expect(revokeOperator(data.email)).rejects.toThrow(/Não há operador ativo/);

    expect(await membershipStatus(tenant.id, accountId)).toEqual(['active']);
    expect(await audit(accountId)).toEqual([]);
  });

  it('vínculo de outro operador no mesmo restaurante continua ativo', async () => {
    const mine = input();
    const other = input();
    const { accountId } = await addOperator(mine);
    const { accountId: otherId } = await addOperator(other);
    const tenant = await createTenant();
    await addMembership(tenant.id, accountId, 'support');
    await addMembership(tenant.id, otherId, 'support');

    await revokeOperator(mine.email);

    expect(await membershipStatus(tenant.id, accountId)).toEqual(['disabled']);
    expect(await membershipStatus(tenant.id, otherId)).toEqual(['active']);
  });

  it('P3: a sessão admin aberta do operador no restaurante dá 403 depois do revoke', async () => {
    const harness = authApp();
    const account = await createLogin();
    await operatorsRepo.add(account.id);
    const tenant = await createTenant();
    await addMembership(tenant.id, account.id, 'support');
    const login = await harness.login(account.email, LOGIN_PASSWORD, { ip: randomIp() });
    expect(login.status).toBe(200);
    const cookie = login.headers.get('set-cookie')!.split(';')[0]!;
    expect((await harness.request('/staff/units', { cookie })).status).toBe(200);

    await revokeOperator(account.email);

    expect((await harness.request('/staff/units', { cookie })).status).toBe(403);
  });
});
