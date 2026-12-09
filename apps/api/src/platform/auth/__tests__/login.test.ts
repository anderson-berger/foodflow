// Login, cookie e sessão gravada (spec 000, seção 15: A1, A2, A3e, A3f, A4).
import { createHash, scryptSync } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { captureLogger } from '../../../../test/http.js';
import { accountsRepo } from '../../db/global-repos/accounts.repo.js';
import { newId } from '../../ids.js';
import { password } from '../password.js';
import {
  authApp,
  createLogin,
  createMember,
  errorCode,
  PASSWORD,
  randomIp,
  sessionsOf,
  throttleKeys,
  throttleRow,
  WRONG,
} from './helpers.js';

// Cada login roda o scrypt de verdade, que é lento de propósito.
vi.setConfig({ testTimeout: 30_000 });

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

describe('A1. login certo', () => {
  it('200, devolve conta e memberships e grava só o hash do token', async () => {
    const { account, memberships } = await createMember('manager');
    const { login, clock } = authApp();
    const ip = randomIp();

    const res = await login(account.email, PASSWORD, { ip, headers: { 'user-agent': 'teste' } });

    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    const { tenant } = memberships[0]!;
    expect(await res.json()).toEqual({
      account,
      memberships: [{ tenantId: tenant.id, tenantName: tenant.name, role: 'manager' }],
    });

    const token = /^ff_session=([^;]+)/.exec(res.headers.get('set-cookie')!)![1]!;
    expect(Buffer.from(token, 'base64url')).toHaveLength(32);
    const sessions = await sessionsOf(account.id);
    expect(sessions).toEqual([
      expect.objectContaining({
        tokenHash: createHash('sha256').update(token).digest(),
        app: 'admin',
        activeTenantId: tenant.id,
        ip,
        userAgent: 'teste',
        lastSeenAt: clock.current,
        expiresAt: new Date(clock.current.getTime() + THIRTY_DAYS_MS),
        revokedAt: null,
      }),
    ]);
    expect(JSON.stringify(sessions)).not.toContain(token);
  });

  it('o e-mail é normalizado antes da busca', async () => {
    const account = await createLogin();
    const res = await authApp().login(`  ${account.email.toUpperCase()} `);
    expect(res.status).toBe(200);
  });

  it('o app da sessão vem do Origin', async () => {
    const account = await createLogin();
    const { login } = authApp({ config: { allowedOrigins: { 'http://kds.localhost': 'kds' } } });
    await login(account.email, PASSWORD, { headers: { origin: 'http://kds.localhost' } });
    await expect(sessionsOf(account.id)).resolves.toMatchObject([{ app: 'kds' }]);
  });

  it.each([
    [{ name: 'ff_session', secure: false }, false],
    [{ name: '__Host-ff_session', secure: true }, true],
  ])('o cookie segue a config %o', async (sessionCookie, secure) => {
    const account = await createLogin();
    const { login, request } = authApp({ config: { sessionCookie } });

    const header = (await login(account.email)).headers.get('set-cookie')!;
    const [pair, ...flags] = header.split('; ');
    expect(pair!.startsWith(`${sessionCookie.name}=`)).toBe(true);
    expect(flags.sort()).toEqual(
      [
        'HttpOnly',
        'Max-Age=2592000',
        'Path=/',
        'SameSite=Lax',
        ...(secure ? ['Secure'] : []),
      ].sort(),
    );
    expect((await request('/auth/me', { cookie: pair! })).status).toBe(200);
  });

  it('o log tem a conta e nunca a senha nem o token', async () => {
    const account = await createLogin();
    const { logger, lines } = captureLogger();
    const { login, request } = authApp({ logger });

    const res = await login(account.email);
    const cookie = res.headers.get('set-cookie')!.split(';')[0]!;
    await request('/auth/me', { cookie });

    expect(lines().at(-1)).toMatchObject({ accountId: account.id, route: '/api/auth/me' });
    const log = JSON.stringify(lines());
    expect(log).not.toContain(PASSWORD);
    expect(log).not.toContain(cookie.split('=')[1]);
  });
});

describe('A2. credenciais erradas', () => {
  it('senha errada e e-mail inexistente → o mesmo 401 invalid_credentials', async () => {
    const account = await createLogin();
    const { login } = authApp();
    const verify = vi.spyOn(password, 'verify');
    const answer = async (email: string) => {
      const res = await login(email, WRONG, { headers: { 'x-request-id': 'igual' } });
      return { status: res.status, cookie: res.headers.get('set-cookie'), body: await res.text() };
    };

    const wrongPassword = await answer(account.email);
    const unknownEmail = await answer(`${newId()}@foodflow.test`);

    expect(wrongPassword).toEqual(unknownEmail);
    expect(wrongPassword).toMatchObject({ status: 401, cookie: null });
    expect(wrongPassword.body).toContain('invalid_credentials');
    // Sem conta, a verificação roda do mesmo jeito (contra o hash fixo).
    expect(verify.mock.calls.map(([, hash]) => hash === null)).toEqual([false, true]);
    await expect(sessionsOf(account.id)).resolves.toEqual([]);
    verify.mockRestore();
  });

  it.each([
    ['sem senha', { email: 'a@foodflow.test' }],
    ['e-mail inválido', { email: 'nada', password: PASSWORD }],
    ['senha gigante', { email: 'a@foodflow.test', password: 'x'.repeat(201) }],
  ])('entrada inválida (%s) → 400', async (_name, body) => {
    const res = await authApp().request('/auth/login', { method: 'POST', body });
    expect(res.status).toBe(400);
    expect(await errorCode(res)).toBe('validation_failed');
  });
});

describe('A3e. hash fraco', () => {
  const weakHash = () => {
    const salt = Buffer.alloc(16, 7);
    const key = scryptSync(PASSWORD, salt, 32, { N: 2 ** 14, r: 8, p: 1 });
    return `scrypt$16384$8$1$${salt.toString('base64')}$${key.toString('base64')}`;
  };

  it('é regravado com os parâmetros atuais depois de um login certo', async () => {
    const account = await createLogin();
    await accountsRepo.updatePasswordHash(account.id, weakHash());

    expect((await authApp().login(account.email)).status).toBe(200);

    const { passwordHash } = (await accountsRepo.findById(account.id))!;
    expect(password.needsRehash(passwordHash!)).toBe(false);
    await expect(password.verify(PASSWORD, passwordHash)).resolves.toBe(true);
  });

  it('não é tocado por um login errado', async () => {
    const account = await createLogin();
    const weak = weakHash();
    await accountsRepo.updatePasswordHash(account.id, weak);

    expect((await authApp().login(account.email, WRONG)).status).toBe(401);
    await expect(accountsRepo.findById(account.id)).resolves.toMatchObject({ passwordHash: weak });
  });
});

describe('A3f. originSecret ligado', () => {
  const config = { originSecret: 's3gredo' };

  it('sem o segredo → 403, e o CloudFront-Viewer-Address forjado não é lido', async () => {
    const account = await createLogin();
    const forged = randomIp();
    const res = await authApp({ config }).login(account.email, WRONG, {
      headers: { 'cloudfront-viewer-address': `${forged}:443` },
    });

    expect(res.status).toBe(403);
    await expect(throttleRow(throttleKeys(account.email, forged).ip)).resolves.toBeUndefined();
  });

  it('com o segredo, o IP vem do CloudFront-Viewer-Address, e não do socket', async () => {
    const account = await createLogin();
    const [viewer, socket] = [randomIp(), randomIp()];
    await authApp({ config }).login(account.email, WRONG, {
      ip: socket,
      headers: { 'x-origin-secret': 's3gredo', 'cloudfront-viewer-address': `${viewer}:443` },
    });

    await expect(throttleRow(throttleKeys(account.email, viewer).ip)).resolves.toBeDefined();
    await expect(throttleRow(throttleKeys(account.email, socket).ip)).resolves.toBeUndefined();
  });

  it('desligado, o CloudFront-Viewer-Address é ignorado', async () => {
    const account = await createLogin();
    const [viewer, socket] = [randomIp(), randomIp()];
    await authApp().login(account.email, WRONG, {
      ip: socket,
      headers: { 'cloudfront-viewer-address': `${viewer}:443` },
    });

    await expect(throttleRow(throttleKeys(account.email, socket).ip)).resolves.toBeDefined();
    await expect(throttleRow(throttleKeys(account.email, viewer).ip)).resolves.toBeUndefined();
  });
});
