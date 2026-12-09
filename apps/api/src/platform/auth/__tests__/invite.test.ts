// Convite do dono: abrir e usar o link (spec 010, 4.3: I5, I6, P7 e P8).
import { randomBytes } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { createAccount } from '../../../../test/factories.js';
import { accountsRepo } from '../../db/global-repos/accounts.repo.js';
import { getDb } from '../../db/kysely.js';
import { newId } from '../../ids.js';
import { invitesRepo, type InvitePurpose } from '../invites.repo.js';
import { hashToken } from '../token.js';
import { authApp, errorCode, randomIp } from './helpers.js';

// O accept roda o scrypt de verdade, que é lento de propósito.
vi.setConfig({ testTimeout: 30_000 });

const NEW_PASSWORD = 'senha-do-convite-1';
const HOUR = 3_600_000;

async function setup(purpose: InvitePurpose = 'first_access') {
  const app = authApp();
  const id = newId();
  const account = await accountsRepo.insert({
    id,
    email: `${id.slice(-12)}@foodflow.test`,
    name: 'Dona do Convite',
    passwordHash: null,
  });
  const operator = await createAccount();
  const invite = (at = app.clock.now()) =>
    invitesRepo.create(getDb(), {
      accountId: account.id,
      purpose,
      createdBy: operator.id,
      now: at,
    });
  const { token } = await invite();
  const check = (t: string, ip = randomIp()) =>
    app.request('/auth/invite/check', { method: 'POST', body: { token: t }, ip });
  const accept = (t: string, password = NEW_PASSWORD, ip = randomIp()) =>
    app.request('/auth/invite/accept', { method: 'POST', body: { token: t, password }, ip });
  return { app, account, token, invite, check, accept };
}

const randomToken = () => randomBytes(32).toString('base64url');
const inviteRow = (token: string) =>
  getDb()
    .selectFrom('accountInvites')
    .selectAll()
    .where('tokenHash', '=', hashToken(token))
    .executeTakeFirstOrThrow();

describe('check', () => {
  it('C1: válido, inexistente, vencido e usado; as três falhas são iguais', async () => {
    const t = await setup();

    const ok = await t.check(t.token);
    expect(ok.status).toBe(200);
    expect(await ok.json()).toEqual({ name: 'Dona do Convite', purpose: 'first_access' });

    const missing = await t.check(randomToken());
    t.app.clock.current = new Date(t.app.clock.now().getTime() + 73 * HOUR);
    const expired = await t.check(t.token);
    t.app.clock.current = new Date(t.app.clock.now().getTime() - 73 * HOUR);
    expect(await t.accept(t.token)).toHaveProperty('status', 204);
    const used = await t.check(t.token);

    const failures = [missing, expired, used];
    for (const res of failures) expect(res.status).toBe(410);
    // O requestId muda a cada resposta; o resto é igual.
    const bodies = await Promise.all(
      failures.map(async (res) => {
        const { error } = (await res.json()) as { error: Record<string, unknown> };
        delete error.requestId;
        return error;
      }),
    );
    expect(bodies[1]).toEqual(bodies[0]);
    expect(bodies[2]).toEqual(bodies[0]);
    expect(bodies[0]).toMatchObject({ code: 'invite_invalid' });
  });

  it('C8: a 21ª chamada do mesmo IP na hora dá 429', async () => {
    const t = await setup();
    const ip = randomIp();
    for (let i = 0; i < 20; i++) expect((await t.check(t.token, ip)).status).toBe(200);
    const res = await t.check(t.token, ip);
    expect(res.status).toBe(429);
    expect(await errorCode(res)).toBe('too_many_attempts');
  });
});

describe('accept', () => {
  it('C2: grava a senha, marca o uso e deixa entrar com ela', async () => {
    const t = await setup();
    const res = await t.accept(t.token);

    expect(res.status).toBe(204);
    expect(res.headers.get('set-cookie')).toBeNull();
    const account = await accountsRepo.findById(t.account.id);
    expect(account!.passwordHash).not.toBeNull();
    expect((await inviteRow(t.token)).usedAt).not.toBeNull();
    const login = await t.app.login(t.account.email, NEW_PASSWORD);
    expect(login.status).toBe(200);
  });

  it('C3: o mesmo link de novo dá 410', async () => {
    const t = await setup();
    expect((await t.accept(t.token)).status).toBe(204);
    expect((await t.accept(t.token)).status).toBe(410);
  });

  it('C4: gerar outro convite invalida o primeiro', async () => {
    const t = await setup();
    const second = await t.invite();
    expect((await t.accept(t.token)).status).toBe(410);
    expect((await t.accept(second.token)).status).toBe(204);
  });

  it('C5: com 73 h o convite venceu', async () => {
    const t = await setup();
    t.app.clock.current = new Date(t.app.clock.now().getTime() + 73 * HOUR);
    expect((await t.accept(t.token)).status).toBe(410);
    expect((await accountsRepo.findById(t.account.id))!.passwordHash).toBeNull();
  });

  it('C6: revoga as sessões abertas da conta', async () => {
    const t = await setup('password_reset');
    // A conta já tem senha: abre duas sessões antes do reset.
    await accountsRepo.updatePasswordHash(
      t.account.id,
      await (await import('../password.js')).password.hash('senha-antiga-123'),
    );
    const a = await t.app.login(t.account.email, 'senha-antiga-123');
    const b = await t.app.login(t.account.email, 'senha-antiga-123');
    const cookies = [a, b].map((res) => res.headers.get('set-cookie')!.split(';')[0]!);
    for (const cookie of cookies) {
      expect((await t.app.request('/auth/me', { cookie })).status).toBe(200);
    }

    expect((await t.accept(t.token)).status).toBe(204);

    const sessions = await getDb()
      .selectFrom('sessions')
      .select('revokedAt')
      .where('accountId', '=', t.account.id)
      .execute();
    expect(sessions).toHaveLength(2);
    for (const s of sessions) expect(s.revokedAt).not.toBeNull();
    for (const cookie of cookies) {
      expect((await t.app.request('/auth/me', { cookie })).status).toBe(401);
    }
  });

  it('C7: antes de usar o link, o login dá invalid_credentials', async () => {
    const t = await setup();
    const res = await t.app.login(t.account.email, NEW_PASSWORD);
    expect(res.status).toBe(401);
    expect(await errorCode(res)).toBe('invalid_credentials');
  });

  it('C9: senha de 9 caracteres dá 400 e o convite segue aberto', async () => {
    const t = await setup();
    const res = await t.accept(t.token, '123456789');
    expect(res.status).toBe(400);
    expect(await errorCode(res)).toBe('validation_failed');
    expect((await inviteRow(t.token)).usedAt).toBeNull();
    expect((await t.check(t.token)).status).toBe(200);
  });
});
