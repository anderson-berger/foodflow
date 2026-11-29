// Isolamento entre tenants (spec 000, seção 15, I1–I9). Roda como foodflow_app, com pool max: 1.
import { sql, type Kysely, type Transaction } from 'kysely';
import type { DB } from '@foodflow/db';
import { describe, expect, it } from 'vitest';
import {
  addMembership,
  createAccount,
  createTenant,
  createUnitRaw,
} from '../../../../test/factories.js';
import { newId } from '../../ids.js';
import { bindTenant } from '../../outbox/tenant-tx.js';
import { getDb } from '../kysely.js';
import { withAccount } from '../with-account.js';
import { withTenant } from '../with-tenant.js';

const RLS_ERROR = /row-level security/;

async function context(db: Kysely<DB> | Transaction<DB>) {
  const { rows } = await sql<{
    pid: number;
    tenant: string | null;
    account: string | null;
    rawTenant: string | null;
  }>`select pg_backend_pid() as pid,
            app_current_tenant() as tenant,
            app_current_account() as account,
            current_setting('app.tenant_id', true) as raw_tenant`.execute(db);
  return rows[0]!;
}

async function tenantWithUnit() {
  const tenant = await createTenant();
  const unitId = await createUnitRaw(tenant.id);
  return { tenantId: tenant.id, unitId };
}

const scope = (tenantId: string) => ({ tenantId, accountId: null });

/** Conta membro de dois tenants, mais uma segunda conta no primeiro. */
async function sharedAccount() {
  const [a, b] = [await tenantWithUnit(), await tenantWithUnit()];
  const account = await createAccount();
  const other = await createAccount();
  const membershipA = await addMembership(a.tenantId, account.id, 'owner');
  const membershipB = await addMembership(b.tenantId, account.id, 'manager');
  const otherMembershipA = await addMembership(a.tenantId, other.id, 'attendant');
  return { a, b, account, other, membershipA, membershipB, otherMembershipA };
}

it('o pool dos testes conecta como foodflow_app', async () => {
  const { rows } = await sql<{ name: string }>`select current_user as name`.execute(getDb());
  expect(rows).toEqual([{ name: 'foodflow_app' }]);
});

describe('isolamento', () => {
  it('I1. com o tenant A, select em units não devolve linhas de B', async () => {
    const a = await tenantWithUnit();
    await tenantWithUnit();
    const units = await withTenant(scope(a.tenantId), (tx) =>
      tx.selectFrom('units').select('id').execute(),
    );
    expect(units).toEqual([{ id: a.unitId }]);
  });

  it('I2. sem tenant definido, select em units devolve zero linhas, sem erro', async () => {
    await tenantWithUnit();
    await expect(getDb().selectFrom('units').selectAll().execute()).resolves.toEqual([]);
  });

  it('I3. com o tenant A, insert em units com o tenant_id de B falha', async () => {
    const [a, b] = [await tenantWithUnit(), await tenantWithUnit()];
    await expect(
      withTenant(scope(a.tenantId), (tx) =>
        tx
          .insertInto('units')
          .values({ id: newId(), tenantId: b.tenantId, name: 'Invasora' })
          .execute(),
      ),
    ).rejects.toThrow(RLS_ERROR);
  });

  it('I4. a transação seguinte na mesma conexão não vê nada', async () => {
    const a = await tenantWithUnit();
    const inside = await withTenant(scope(a.tenantId), context);
    expect(inside.tenant).toBe(a.tenantId);

    await getDb()
      .transaction()
      .execute(async (trx) => {
        const after = await context(trx);
        // Mesma conexão, e a variável volta como '' (não NULL): é o caso que o nullif cobre.
        expect(after).toMatchObject({ pid: inside.pid, rawTenant: '', tenant: null });
        await expect(trx.selectFrom('units').selectAll().execute()).resolves.toEqual([]);
      });
  });

  it('I5. membership_units não aceita unidade de B numa membership de A', async () => {
    const [a, b] = [await tenantWithUnit(), await tenantWithUnit()];
    const account = await createAccount();
    const membershipId = await addMembership(a.tenantId, account.id, 'attendant');
    const link = (unitId: string) =>
      withTenant(scope(a.tenantId), (tx) =>
        tx
          .insertInto('membershipUnits')
          .values({ tenantId: a.tenantId, membershipId, unitId })
          .execute(),
      );

    await expect(link(b.unitId)).rejects.toMatchObject({ code: '23503' });
    await expect(link(a.unitId)).resolves.toBeDefined();
  });

  it('I6. withAccount devolve só as memberships da conta, de todos os tenants', async () => {
    const { account, membershipA, membershipB } = await sharedAccount();
    await withAccount(account.id, async (tx) => {
      expect(tx.accountId).toBe(account.id);
      const memberships = await tx.selectFrom('tenantMemberships').select('id').execute();
      expect(memberships.map((m) => m.id).sort()).toEqual([membershipA, membershipB].sort());
      await expect(tx.selectFrom('units').selectAll().execute()).resolves.toEqual([]);
    });
  });

  it('I7. com withAccount, tenant_memberships é só de leitura', async () => {
    const { a, account, membershipA } = await sharedAccount();
    const newTenant = await createTenant();

    await expect(
      withAccount(account.id, (tx) =>
        tx
          .insertInto('tenantMemberships')
          .values({ id: newId(), tenantId: newTenant.id, accountId: account.id, role: 'owner' })
          .execute(),
      ),
    ).rejects.toThrow(RLS_ERROR);

    // No Postgres, um update barrado pelo RLS não dá erro: ele não alcança nenhuma linha.
    const update = await withAccount(account.id, (tx) =>
      tx.updateTable('tenantMemberships').set({ role: 'courier' }).executeTakeFirstOrThrow(),
    );
    expect(update.numUpdatedRows).toBe(0n);
    const stored = await withTenant(scope(a.tenantId), (tx) =>
      tx
        .selectFrom('tenantMemberships')
        .select('role')
        .where('id', '=', membershipA)
        .executeTakeFirstOrThrow(),
    );
    expect(stored.role).toBe('owner');
  });

  it('I8. bindTenant vale até o fim da transação, e só até o fim dela', async () => {
    const a = await tenantWithUnit();
    const account = await createAccount();

    await getDb()
      .transaction()
      .execute(async (trx) => {
        await sql`select set_config('app.account_id', ${account.id}, true)`.execute(trx);
        expect(await context(trx)).toMatchObject({ tenant: null, account: account.id });

        const tx = await bindTenant(trx, a.tenantId);
        expect(tx.tenantId).toBe(a.tenantId);
        expect(await context(tx)).toMatchObject({ tenant: a.tenantId, account: null });
        await expect(tx.selectFrom('units').select('id').execute()).resolves.toEqual([
          { id: a.unitId },
        ]);
      });

    expect(await context(getDb())).toMatchObject({ tenant: null, account: null });
  });

  it('I9. com o tenant A, a conta não vê a própria membership de B', async () => {
    const { a, account, membershipA, otherMembershipA } = await sharedAccount();
    const memberships = await withTenant({ tenantId: a.tenantId, accountId: account.id }, (tx) =>
      tx.selectFrom('tenantMemberships').select('id').execute(),
    );
    expect(memberships.map((m) => m.id).sort()).toEqual([membershipA, otherMembershipA].sort());
  });
});
