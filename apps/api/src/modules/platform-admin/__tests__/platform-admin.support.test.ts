// Entrar e sair do suporte pela API (spec 010: S1 a S5, A5, P10).
import { sql } from 'kysely';
import { describe, expect, it } from 'vitest';
import { addMembership, createTenant } from '../../../../test/factories.js';
import { testConfig } from '../../../../test/http.js';
import {
  authApp,
  createLogin,
  errorCode,
  PASSWORD,
  randomIp,
} from '../../../platform/auth/__tests__/helpers.js';
import { operatorsRepo } from '../../../platform/auth/operators.repo.js';
import { getDb } from '../../../platform/db/kysely.js';
import { newId } from '../../../platform/ids.js';
import { withTenant } from '../../../platform/db/with-tenant.js';

const PLATFORM_ORIGIN = 'http://127.0.0.1:9100';

async function setup() {
  const config = testConfig();
  const harness = authApp({
    config: { allowedOrigins: { ...config.allowedOrigins, [PLATFORM_ORIGIN]: 'platform' } },
  });
  const account = await createLogin();
  await operatorsRepo.add(account.id);
  const cookieOf = (res: Response) => res.headers.get('set-cookie')!.split(';')[0]!;
  const platformLogin = await harness.login(account.email, PASSWORD, {
    headers: { origin: PLATFORM_ORIGIN },
    ip: randomIp(),
  });
  const platformCookie = cookieOf(platformLogin);

  const platform = (method: 'GET' | 'POST' | 'DELETE', path: string, body?: unknown) =>
    harness.request(path, {
      method,
      cookie: platformCookie,
      ...(body === undefined ? {} : { body }),
    });
  const enter = (tenantId: string) => platform('POST', `/platform/tenants/${tenantId}/support`);
  const leave = (tenantId: string) => platform('DELETE', `/platform/tenants/${tenantId}/support`);
  /** Sessão `admin` do operador, com a própria senha (157). */
  const adminCookie = async () => {
    const res = await harness.login(account.email, PASSWORD, { ip: randomIp() });
    expect(res.status).toBe(200);
    return cookieOf(res);
  };
  return { ...harness, account, platform, enter, leave, adminCookie, platformCookie };
}

const membershipOf = (tenantId: string, accountId: string) =>
  withTenant({ tenantId, accountId: null }, (tx) =>
    tx
      .selectFrom('tenantMemberships')
      .selectAll()
      .where('tenantId', '=', tenantId)
      .where('accountId', '=', accountId)
      .execute(),
  );

const auditOf = async (tenantId: string) =>
  (
    await getDb()
      .selectFrom('platformAudit')
      .select(['action', 'operatorAccountId'])
      .where('tenantId', '=', tenantId)
      .orderBy('at')
      .orderBy('id')
      .execute()
  ).map((row) => row.action);

async function suspend(tenantId: string) {
  await sql`update tenants set status = 'suspended' where id = ${tenantId}`.execute(getDb());
}

describe('entrar e sair', () => {
  it('P10: entra, não cria unidade, mexe no cardápio pelo admin, sai e perde o acesso', async () => {
    const t = await setup();
    const tenant = await createTenant();

    const entered = await t.enter(tenant.id);
    expect(entered.status).toBe(200);
    expect(await entered.json()).toEqual({ active: true, adminUrl: 'http://localhost:9000' });

    const cookie = await t.adminCookie();
    const me = await (await t.request('/auth/me', { cookie })).json();
    expect(me).toMatchObject({ role: 'support', unitScope: 'all' });

    const unit = await t.request('/staff/units', {
      method: 'POST',
      cookie,
      body: { name: 'Filial' },
    });
    // Nem o suporte cria unidade (spec 014, decisão 181).
    expect(unit.status).toBe(403);
    const category = await t.request('/staff/products/categories', {
      method: 'POST',
      cookie,
      body: { name: 'Cervejas' },
    });
    expect(category.status).toBe(201);

    expect((await t.leave(tenant.id)).status).toBe(200);
    const after = await t.request('/staff/units', { cookie });
    expect({ status: after.status, code: await errorCode(after) }).toEqual({
      status: 403,
      code: 'tenant_not_selected',
    });

    expect(await auditOf(tenant.id)).toEqual(['support.enter', 'support.leave']);
  });

  it('S1: reativa a membership desativada, sem criar outra', async () => {
    const t = await setup();
    const tenant = await createTenant();
    await t.enter(tenant.id);
    await t.leave(tenant.id);
    expect(await membershipOf(tenant.id, t.account.id)).toMatchObject([{ status: 'disabled' }]);

    expect((await t.enter(tenant.id)).status).toBe(200);

    expect(await membershipOf(tenant.id, t.account.id)).toMatchObject([
      { role: 'support', status: 'active' },
    ]);
    expect(await auditOf(tenant.id)).toEqual(['support.enter', 'support.leave', 'support.enter']);
  });

  it('S2: entrar duas vezes dá 200 e uma auditoria só', async () => {
    const t = await setup();
    const tenant = await createTenant();
    expect((await t.enter(tenant.id)).status).toBe(200);
    expect((await t.enter(tenant.id)).status).toBe(200);
    expect(await auditOf(tenant.id)).toEqual(['support.enter']);
  });

  it('S3: sair sem estar em suporte dá 200 e nenhuma auditoria', async () => {
    const t = await setup();
    const tenant = await createTenant();
    const res = await t.leave(tenant.id);
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ active: false });
    expect(await auditOf(tenant.id)).toEqual([]);
  });

  it('S2: conta que já é manager do restaurante → 409 already_member', async () => {
    const t = await setup();
    const tenant = await createTenant();
    await addMembership(tenant.id, t.account.id, 'manager');

    const res = await t.enter(tenant.id);

    expect(res.status).toBe(409);
    await expect(errorCode(res)).resolves.toBe('already_member');
    expect(await membershipOf(tenant.id, t.account.id)).toMatchObject([{ role: 'manager' }]);
    expect(await auditOf(tenant.id)).toEqual([]);
  });

  it('S4: restaurante suspenso → 409 invalid_status', async () => {
    const t = await setup();
    const tenant = await createTenant();
    await suspend(tenant.id);

    const res = await t.enter(tenant.id);

    expect(res.status).toBe(409);
    await expect(errorCode(res)).resolves.toBe('invalid_status');
    expect(await membershipOf(tenant.id, t.account.id)).toEqual([]);
  });

  it('restaurante inexistente → 404; sem sessão da plataforma → 401', async () => {
    const t = await setup();
    const tenant = await createTenant();
    const missing = '0198a227-dd5a-7f50-8e7d-ff8cacfb9999';
    expect((await t.enter(missing)).status).toBe(404);
    expect((await t.leave(missing)).status).toBe(404);
    const anonymous = await t.request(`/platform/tenants/${tenant.id}/support`, {
      method: 'POST',
    });
    expect(anonymous.status).toBe(401);
  });

  it('o detalhe diz se a conta de quem pediu está em suporte', async () => {
    const t = await setup();
    // Pela API, para o restaurante ter o domínio que o detalhe lê.
    const slug = `sup-${newId().slice(-12)}`;
    const created = await t.platform('POST', '/platform/tenants', {
      name: 'Pizzaria Suporte',
      slug,
      plan: null,
      storeModel: 'standard',
      notes: null,
      ownerName: 'Dona Teste',
      ownerEmail: `dono-${slug}@foodflow.test`,
    });
    const tenant = ((await created.json()) as { tenant: { id: string } }).tenant;
    const detail = async () =>
      (await (await t.platform('GET', `/platform/tenants/${tenant.id}`)).json()) as {
        support: { active: boolean; adminUrl: string };
      };

    expect((await detail()).support).toEqual({ active: false, adminUrl: 'http://localhost:9000' });
    await t.enter(tenant.id);
    expect((await detail()).support.active).toBe(true);
    await t.leave(tenant.id);
    expect((await detail()).support.active).toBe(false);
  });

  it('isolamento: entrar no restaurante A não dá acesso ao B', async () => {
    const t = await setup();
    const a = await createTenant();
    const b = await createTenant();
    await t.enter(a.id);
    const cookie = await t.adminCookie();

    const res = await t.request('/auth/select-tenant', {
      method: 'POST',
      cookie,
      body: { tenantId: b.id },
    });

    expect(res.status).toBe(404);
    expect(await membershipOf(b.id, t.account.id)).toEqual([]);
  });
});

describe('POST /staff/support/leave', () => {
  it('com o papel support: desliga, audita com o operador como autor e derruba o acesso', async () => {
    const t = await setup();
    const tenant = await createTenant();
    await t.enter(tenant.id);
    const cookie = await t.adminCookie();

    const res = await t.request('/staff/support/leave', { method: 'POST', cookie });

    expect(res.status).toBe(200);
    expect(await membershipOf(tenant.id, t.account.id)).toMatchObject([{ status: 'disabled' }]);
    const audit = await getDb()
      .selectFrom('platformAudit')
      .select(['action', 'operatorAccountId'])
      .where('tenantId', '=', tenant.id)
      .where('action', '=', 'support.leave')
      .execute();
    expect(audit).toEqual([{ action: 'support.leave', operatorAccountId: t.account.id }]);
    expect((await t.request('/staff/units', { cookie })).status).toBe(403);
  });

  it('com o papel owner → 403 forbidden, e nada muda', async () => {
    const t = await setup();
    const tenant = await createTenant();
    const owner = await createLogin();
    await addMembership(tenant.id, owner.id, 'owner');
    const cookie = await t.signIn(owner.email);

    const res = await t.request('/staff/support/leave', { method: 'POST', cookie });

    expect(res.status).toBe(403);
    await expect(errorCode(res)).resolves.toBe('forbidden');
    expect(await membershipOf(tenant.id, owner.id)).toMatchObject([{ status: 'active' }]);
    expect(await auditOf(tenant.id)).toEqual([]);
  });

  it('a sessão da plataforma não entra na rota do admin', async () => {
    const t = await setup();
    const res = await t.request('/staff/support/leave', {
      method: 'POST',
      cookie: t.platformCookie,
    });
    expect(res.status).toBe(401);
  });
});
