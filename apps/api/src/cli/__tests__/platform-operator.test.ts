import { describe, expect, it } from 'vitest';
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
