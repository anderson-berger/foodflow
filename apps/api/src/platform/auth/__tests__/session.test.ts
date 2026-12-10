// Sessão, empresa ativa, origem e logout (spec 000, seção 15: A4–A9).
import { ROLE_PERMISSIONS } from '@foodflow/contracts';
import { describe, expect, it, vi } from 'vitest';
import { createTenant, createUnitRaw } from '../../../../test/factories.js';
import { getDb } from '../../db/kysely.js';
import { withTenant } from '../../db/with-tenant.js';
import { authApp, createMember, errorCode, ORIGIN, sessionsOf, suspendTenant } from './helpers.js';

// Cada login roda o scrypt de verdade, que é lento de propósito.
vi.setConfig({ testTimeout: 30_000 });

type App = ReturnType<typeof authApp>;

const selectTenant = (app: App, cookie: string, tenantId: string) =>
  app.request('/auth/tenant', { method: 'POST', cookie, body: { tenantId } });

const disableMembership = (tenantId: string, membershipId: string) =>
  withTenant({ tenantId, accountId: null }, (tx) =>
    tx
      .updateTable('tenantMemberships')
      .set({ status: 'disabled' })
      .where('id', '=', membershipId)
      .execute(),
  );

async function expectError(res: Response, status: number, code: string) {
  expect({ status: res.status, code: await errorCode(res) }).toEqual({ status, code });
}

describe('A4. empresa ativa', () => {
  it('com uma membership, o login já a define', async () => {
    const { account, memberships } = await createMember('owner');
    const app = authApp();
    const cookie = await app.signIn(account.email);
    const { tenant, membershipId } = memberships[0]!;

    const me = await app.request('/auth/me', { cookie });
    expect(await me.json()).toEqual({
      account,
      memberships: [{ tenantId: tenant.id, tenantName: tenant.name, role: 'owner' }],
      activeTenant: { id: tenant.id, name: tenant.name, slug: tenant.slug },
      role: 'owner',
      permissions: ROLE_PERMISSIONS.owner,
      unitScope: 'all',
    });
    const ping = await app.request('/staff/ping', { cookie });
    expect(ping.status).toBe(200);
    expect(ping.headers.get('cache-control')).toBe('no-store');
    expect(await ping.json()).toEqual({
      accountId: account.id,
      tenantId: tenant.id,
      membershipId,
      role: 'owner',
      unitScope: 'all',
    });
  });

  it('com duas, exige POST /api/auth/tenant', async () => {
    const { account, memberships } = await createMember('owner', 'kitchen');
    const app = authApp();
    const cookie = await app.signIn(account.email);

    await expectError(await app.request('/staff/ping', { cookie }), 403, 'tenant_not_selected');
    const before = await app.request('/auth/me', { cookie });
    expect(await before.json()).toEqual({
      account,
      // Por nome da empresa, como no login.
      memberships: memberships
        .map(({ tenant }, index) => ({
          tenantId: tenant.id,
          tenantName: tenant.name,
          role: index === 0 ? 'owner' : 'kitchen',
        }))
        .sort((a, b) => a.tenantName.localeCompare(b.tenantName)),
      activeTenant: null,
      role: null,
      permissions: [],
      unitScope: null,
    });

    const second = memberships[1]!.tenant.id;
    expect((await selectTenant(app, cookie, second)).status).toBe(204);
    const ping = await app.request('/staff/ping', { cookie });
    expect(await ping.json()).toMatchObject({ tenantId: second, role: 'kitchen' });
  });

  it('quem não é dono tem só as unidades de membership_units', async () => {
    const { account, memberships } = await createMember('attendant');
    const { tenant, membershipId } = memberships[0]!;
    const unitId = await createUnitRaw(tenant.id, 'Liberada');
    await createUnitRaw(tenant.id, 'Outra');
    await withTenant({ tenantId: tenant.id, accountId: null }, (tx) =>
      tx
        .insertInto('membershipUnits')
        .values({ tenantId: tenant.id, membershipId, unitId })
        .execute(),
    );
    const app = authApp();
    const cookie = await app.signIn(account.email);

    const me = await app.request('/auth/me', { cookie });
    expect(await me.json()).toMatchObject({
      role: 'attendant',
      permissions: ROLE_PERMISSIONS.attendant,
      unitScope: [unitId],
    });
  });

  it('o login não lista membership desativada nem empresa suspensa', async () => {
    const { account, memberships } = await createMember('owner', 'manager', 'courier');
    await disableMembership(memberships[0]!.tenant.id, memberships[0]!.membershipId);
    await suspendTenant(memberships[1]!.tenant.id);

    const res = await authApp().login(account.email);

    const active = memberships[2]!.tenant.id;
    expect(await res.json()).toMatchObject({ memberships: [{ tenantId: active }] });
    await expect(sessionsOf(account.id)).resolves.toMatchObject([{ activeTenantId: active }]);
  });
});

describe('P9. login com a empresa suspensa', () => {
  it('só vínculo com empresa suspensa → 403 tenant_suspended, sem sessão', async () => {
    const { account, memberships } = await createMember('owner');
    await suspendTenant(memberships[0]!.tenant.id);

    const res = await authApp().login(account.email);

    await expectError(res, 403, 'tenant_suspended');
    await expect(sessionsOf(account.id)).resolves.toEqual([]);
  });

  it('com outra membership ativa, entra normal', async () => {
    const { account, memberships } = await createMember('owner', 'manager');
    await suspendTenant(memberships[0]!.tenant.id);

    const res = await authApp().login(account.email);

    expect(res.status).toBe(200);
    await expect(sessionsOf(account.id)).resolves.toHaveLength(1);
  });

  it('sem nenhuma membership: segue o caminho de hoje (200, sem empresa)', async () => {
    const { account } = await createMember();
    expect((await authApp().login(account.email)).status).toBe(200);
  });
});

describe('A5. escolher uma empresa sem acesso → 404', () => {
  it('sem membership', async () => {
    const { account } = await createMember('owner', 'owner');
    const stranger = await createTenant();
    const app = authApp();
    const cookie = await app.signIn(account.email);

    await expectError(await selectTenant(app, cookie, stranger.id), 404, 'not_found');
    await expect(sessionsOf(account.id)).resolves.toMatchObject([{ activeTenantId: null }]);
  });

  it.each(['membership desativada', 'empresa suspensa'])('com %s', async (reason) => {
    const { account, memberships } = await createMember('owner', 'owner');
    const app = authApp();
    const cookie = await app.signIn(account.email);
    const { tenant, membershipId } = memberships[0]!;
    if (reason === 'empresa suspensa') await suspendTenant(tenant.id);
    else await disableMembership(tenant.id, membershipId);

    await expectError(await selectTenant(app, cookie, tenant.id), 404, 'not_found');
  });
});

describe('A6. sessão inválida → 401', () => {
  it.each<[string, string | undefined]>([
    ['sem cookie', undefined],
    ['com um token desconhecido', 'ff_session=nao-existe'],
  ])('%s', async (_name, cookie) => {
    const { request } = authApp();
    for (const path of ['/auth/me', '/staff/ping']) {
      await expectError(
        await request(path, { ...(cookie ? { cookie } : {}) }),
        401,
        'unauthenticated',
      );
    }
  });

  it('sessão revogada', async () => {
    const { account } = await createMember('owner');
    const app = authApp();
    const cookie = await app.signIn(account.email);
    await getDb()
      .updateTable('sessions')
      .set({ revokedAt: app.clock.current })
      .where('accountId', '=', account.id)
      .execute();

    await expectError(await app.request('/auth/me', { cookie }), 401, 'unauthenticated');
  });

  it('sessão expirada pelo relógio injetado; o uso não estende a validade', async () => {
    const { account } = await createMember('owner');
    const app = authApp();
    const cookie = await app.signIn(account.email);
    const expiresAt = app.clock.current.getTime() + 30 * 24 * 60 * 60 * 1000;

    app.clock.current = new Date(expiresAt - 1);
    expect((await app.request('/auth/me', { cookie })).status).toBe(200);
    app.clock.current = new Date(expiresAt);
    await expectError(await app.request('/auth/me', { cookie }), 401, 'unauthenticated');
  });

  it('last_seen_at é atualizado no máximo a cada 5 min', async () => {
    const { account } = await createMember('owner');
    const app = authApp();
    const cookie = await app.signIn(account.email);
    const start = app.clock.current.getTime();
    const lastSeenAfter = async (ms: number) => {
      app.clock.current = new Date(start + ms);
      await app.request('/auth/me', { cookie });
      return (await sessionsOf(account.id))[0]!.lastSeenAt.getTime() - start;
    };

    expect(await lastSeenAfter(5 * 60_000 - 1)).toBe(0);
    expect(await lastSeenAfter(5 * 60_000)).toBe(5 * 60_000);
    expect(await lastSeenAfter(6 * 60_000)).toBe(5 * 60_000);
  });
});

describe('A7. origem', () => {
  it.each<[string, Record<string, string | undefined>]>([
    ['sem Origin', { origin: undefined }],
    ['com Origin fora da lista', { origin: 'https://invasor.example' }],
    ['com Origin que é nome do protótipo', { origin: 'constructor' }],
    ['sem Content-Type', { 'content-type': undefined }],
    ['com Content-Type de formulário', { 'content-type': 'application/x-www-form-urlencoded' }],
  ])('POST %s → 403 forbidden, em todas as rotas', async (_name, headers) => {
    const { account, memberships } = await createMember('owner');
    const app = authApp();
    const cookie = await app.signIn(account.email);

    for (const path of ['/auth/login', '/auth/tenant', '/auth/logout', '/staff/ping']) {
      const body = { tenantId: memberships[0]!.tenant.id };
      const res = await app.request(path, { method: 'POST', cookie, body, headers });
      await expectError(res, 403, 'forbidden');
    }
    // O logout barrado não revogou a sessão.
    await expect(sessionsOf(account.id)).resolves.toMatchObject([{ revokedAt: null }]);
  });

  it('aceita Content-Type com charset, e o GET passa sem Origin', async () => {
    const { account } = await createMember('owner');
    const app = authApp();
    const res = await app.login(account.email, undefined, {
      headers: { origin: ORIGIN, 'content-type': 'Application/JSON; charset=utf-8' },
    });
    expect(res.status).toBe(200);
    const cookie = res.headers.get('set-cookie')!.split(';')[0]!;
    expect((await app.request('/auth/me', { cookie })).status).toBe(200);
  });
});

describe('A8. empresa ativa que perdeu a validade → 403 tenant_not_selected', () => {
  it.each(['membership desativada', 'empresa suspensa'])('com %s', async (reason) => {
    const { account, memberships } = await createMember('manager');
    const app = authApp();
    const cookie = await app.signIn(account.email);
    expect((await app.request('/staff/ping', { cookie })).status).toBe(200);

    const { tenant, membershipId } = memberships[0]!;
    if (reason === 'empresa suspensa') await suspendTenant(tenant.id);
    else await disableMembership(tenant.id, membershipId);

    await expectError(await app.request('/staff/ping', { cookie }), 403, 'tenant_not_selected');
    const me = await app.request('/auth/me', { cookie });
    // A empresa que perdeu a validade também sai da lista de escolha.
    expect(await me.json()).toMatchObject({ memberships: [], activeTenant: null, permissions: [] });
  });
});

describe('A9. logout sempre responde 204', () => {
  const logout = (app: App, cookie?: string) =>
    app.request('/auth/logout', { method: 'POST', ...(cookie ? { cookie } : {}) });

  it('sem cookie', async () => {
    expect((await logout(authApp())).status).toBe(204);
  });

  it('com sessão ativa, revoga e apaga o cookie; de novo, com ela revogada, também 204', async () => {
    const { account } = await createMember('owner');
    const app = authApp();
    const cookie = await app.signIn(account.email);
    app.clock.current = new Date(app.clock.current.getTime() + 1000);
    const revokedAt = app.clock.current;

    const first = await logout(app, cookie);
    expect(first.status).toBe(204);
    expect(first.headers.get('set-cookie')).toMatch(/^ff_session=;.*Max-Age=0/);
    await expect(sessionsOf(account.id)).resolves.toMatchObject([{ revokedAt }]);
    expect((await app.request('/auth/me', { cookie })).status).toBe(401);

    app.clock.current = new Date(revokedAt.getTime() + 1000);
    expect((await logout(app, cookie)).status).toBe(204);
    await expect(sessionsOf(account.id)).resolves.toMatchObject([{ revokedAt }]);
  });

  it('apaga o cookie __Host- com as flags que o prefixo exige', async () => {
    const config = { sessionCookie: { name: '__Host-ff_session', secure: true } };
    const res = await logout(authApp({ config }));
    expect(res.status).toBe(204);
    expect(res.headers.get('set-cookie')).toMatch(/^__Host-ff_session=;.*Max-Age=0.*Secure/);
  });
});
