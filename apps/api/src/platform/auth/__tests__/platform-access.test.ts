// Operador, sessão platform e isolamento nas duas direções (spec 010, A1 a A4; M1 a M9).
import { describe, expect, it } from 'vitest';
import { testConfig } from '../../../../test/http.js';
import { accountsRepo } from '../../db/global-repos/accounts.repo.js';
import { getDb } from '../../db/kysely.js';
import { newId } from '../../ids.js';
import { operatorsRepo } from '../operators.repo.js';
import { password } from '../password.js';
import {
  authApp,
  createLogin,
  createMember,
  errorCode,
  failures,
  ORIGIN,
  PASSWORD,
  randomIp,
  sessionsOf,
} from './helpers.js';

const PLATFORM_ORIGIN = 'http://127.0.0.1:9100';

function platformApp() {
  const config = testConfig();
  const harness = authApp({
    config: { allowedOrigins: { ...config.allowedOrigins, [PLATFORM_ORIGIN]: 'platform' } },
  });
  const platformLogin = (email: string, plain = PASSWORD, ip = randomIp()) =>
    harness.login(email, plain, { headers: { origin: PLATFORM_ORIGIN }, ip });
  async function platformSignIn(email: string) {
    const res = await platformLogin(email);
    if (res.status !== 200) throw new Error(`login platform falhou: ${res.status}`);
    return res.headers.get('set-cookie')!.split(';')[0]!;
  }
  return { ...harness, platformLogin, platformSignIn };
}

async function createOperator() {
  const account = await createLogin();
  await operatorsRepo.add(account.id);
  return account;
}

describe('login da origem platform', () => {
  it('M1: operador ativo entra; a sessão é platform e não há memberships', async () => {
    const operator = await createOperator();
    const res = await platformApp().platformLogin(operator.email);

    expect(res.status).toBe(200);
    const body = (await res.json()) as { account: { id: string }; memberships: unknown[] };
    expect(body.account.id).toBe(operator.id);
    expect(body.memberships).toEqual([]);
    const sessions = await sessionsOf(operator.id);
    expect(sessions.map((s) => s.app)).toEqual(['platform']);
    expect(sessions[0]!.activeTenantId).toBeNull();
  });

  it('M2: dono comum com a senha certa recebe invalid_credentials, sem sessão, e conta no throttle', async () => {
    const { account } = await createMember('owner');
    const ip = randomIp();
    const res = await platformApp().platformLogin(account.email, PASSWORD, ip);

    expect(res.status).toBe(401);
    await expect(errorCode(res)).resolves.toBe('invalid_credentials');
    expect(await sessionsOf(account.id)).toEqual([]);
    await expect(failures(account.email, ip)).resolves.toMatchObject({ emailIp: 1 });
  });

  it('M3: operador revogado recebe invalid_credentials', async () => {
    const operator = await createOperator();
    await operatorsRepo.revoke(operator.id, new Date());
    const res = await platformApp().platformLogin(operator.email);

    expect(res.status).toBe(401);
    await expect(errorCode(res)).resolves.toBe('invalid_credentials');
    expect(await sessionsOf(operator.id)).toEqual([]);
  });

  it('M4: conta sem senha recebe invalid_credentials em qualquer origem', async () => {
    const operator = await createOperator();
    await getDb()
      .updateTable('accounts')
      .set({ passwordHash: null })
      .where('id', '=', operator.id)
      .execute();
    const harness = platformApp();

    for (const res of [
      await harness.platformLogin(operator.email),
      await harness.login(operator.email),
    ]) {
      expect(res.status).toBe(401);
      await expect(errorCode(res)).resolves.toBe('invalid_credentials');
    }
    expect(await sessionsOf(operator.id)).toEqual([]);
  });
});

describe('GET /platform/me', () => {
  it('M5: 200 com a conta para a sessão platform; 401 sem cookie', async () => {
    const operator = await createOperator();
    const harness = platformApp();
    const cookie = await harness.platformSignIn(operator.email);

    const res = await harness.request('/platform/me', { cookie });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      account: { id: operator.id, email: operator.email, name: operator.name },
    });
    expect((await harness.request('/platform/me')).status).toBe(401);
  });

  it('M6: sessão admin da conta de um operador recebe 401 unauthenticated', async () => {
    const operator = await createOperator();
    const harness = platformApp();
    const cookie = await harness.signIn(operator.email);

    const res = await harness.request('/platform/me', { cookie });
    expect(res.status).toBe(401);
    await expect(errorCode(res)).resolves.toBe('unauthenticated');
  });

  it('M7: sessão platform recebe 401 em /staff e em POST /auth/tenant', async () => {
    const operator = await createOperator();
    const harness = platformApp();
    const cookie = await harness.platformSignIn(operator.email);

    const staff = await harness.request('/staff/ping', { cookie });
    expect(staff.status).toBe(401);
    const select = await harness.request('/auth/tenant', {
      method: 'POST',
      cookie,
      body: { tenantId: newId() },
    });
    expect(select.status).toBe(401);
  });

  it('M7b: o 401 de /staff vale também para operador que é dono de um restaurante', async () => {
    const { account } = await createMember('owner');
    await operatorsRepo.add(account.id);
    const harness = platformApp();
    const cookie = await harness.platformSignIn(account.email);

    expect((await harness.request('/staff/ping', { cookie })).status).toBe(401);
    // A sessão admin da mesma conta continua funcionando em /staff.
    const adminCookie = await harness.signIn(account.email);
    expect((await harness.request('/staff/ping', { cookie: adminCookie })).status).toBe(200);
  });

  it('M8: revogar o operador derruba a sessão platform aberta', async () => {
    const operator = await createOperator();
    const harness = platformApp();
    const cookie = await harness.platformSignIn(operator.email);
    expect((await harness.request('/platform/me', { cookie })).status).toBe(200);

    await operatorsRepo.revoke(operator.id, new Date());

    expect((await harness.request('/platform/me', { cookie })).status).toBe(401);
  });
});

describe('origens admin e kds', () => {
  it('M9: o login pela origem admin segue igual (conta sem operador, sem restaurante)', async () => {
    const account = await createLogin();
    const res = await platformApp().login(account.email, PASSWORD, {
      headers: { origin: ORIGIN },
    });
    expect(res.status).toBe(200);
    expect((await sessionsOf(account.id)).map((s) => s.app)).toEqual(['admin']);
    await expect(
      password.verify(PASSWORD, (await accountsRepo.findById(account.id))!.passwordHash),
    ).resolves.toBe(true);
  });
});
