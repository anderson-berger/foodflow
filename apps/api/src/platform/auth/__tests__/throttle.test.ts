// Limite de tentativas (spec 000, seção 15: A3, A3b–A3d, A3g, A3i, A3k, A3l).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { getDb } from '../../db/kysely.js';
import { newId } from '../../ids.js';
import { password } from '../password.js';
import { throttle } from '../throttle.js';
import {
  authApp,
  createLogin,
  errorCode,
  failures,
  LIMITS,
  PASSWORD,
  randomIp,
  throttleKeys,
  throttleRow,
  WRONG,
} from './helpers.js';

// Cada login roda o scrypt de verdade, que é lento de propósito.
vi.setConfig({ testTimeout: 30_000 });

const MINUTE = 60 * 1000;
const unknownEmail = () => `${newId()}@foodflow.test`;
const later = (date: Date, ms: number) => new Date(date.getTime() + ms);

type App = ReturnType<typeof authApp>;

async function statuses(app: App, times: number, email: string, plain: string, ip: string) {
  const result = [];
  for (let i = 0; i < times; i++) result.push((await app.login(email, plain, { ip })).status);
  return result;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('limite por e-mail e IP', () => {
  it('A3. a 6ª tentativa é barrada, mesmo com a senha certa, até a janela vencer', async () => {
    const account = await createLogin();
    const app = authApp();
    const ip = randomIp();

    expect(await statuses(app, 5, account.email, WRONG, ip)).toEqual([401, 401, 401, 401, 401]);
    const blocked = await app.login(account.email, PASSWORD, { ip });
    expect(blocked.status).toBe(429);
    expect(await errorCode(blocked)).toBe('too_many_attempts');

    app.clock.current = later(app.clock.current, 15 * MINUTE - 1);
    expect((await app.login(account.email, PASSWORD, { ip })).status).toBe(429);
    app.clock.current = later(app.clock.current, 1);
    expect((await app.login(account.email, PASSWORD, { ip })).status).toBe(200);
  });

  it('A3b. e-mail inexistente dá a mesma sequência', async () => {
    const app = authApp();
    expect(await statuses(app, 6, unknownEmail(), WRONG, randomIp())).toEqual([
      401, 401, 401, 401, 401, 429,
    ]);
  });

  it('A3c. o bloqueio num IP não vale para outro', async () => {
    const account = await createLogin();
    const app = authApp();
    await statuses(app, 6, account.email, WRONG, randomIp());
    expect((await app.login(account.email, PASSWORD, { ip: randomIp() })).status).toBe(200);
  });

  it('A3g. tentativas com 429 não contam', async () => {
    const account = await createLogin();
    const app = authApp();
    const ip = randomIp();
    await statuses(app, 5, account.email, WRONG, ip);

    expect(new Set(await statuses(app, 20, account.email, WRONG, ip))).toEqual(new Set([429]));
    // As outras chaves também não foram cobradas pelas tentativas barradas.
    await expect(failures(account.email, ip)).resolves.toEqual({ emailIp: 5, email: 5, ip: 5 });

    app.clock.current = later(app.clock.current, 15 * MINUTE);
    expect((await app.login(account.email, PASSWORD, { ip })).status).toBe(200);
  });

  it('A3i. depois do fim da janela a contagem recomeça', async () => {
    const email = unknownEmail();
    const ip = randomIp();
    const app = authApp();
    await statuses(app, 3, email, WRONG, ip);

    app.clock.current = later(app.clock.current, 16 * MINUTE);
    await app.login(email, WRONG, { ip });

    await expect(throttleRow(throttleKeys(email, ip).emailIp)).resolves.toMatchObject({
      failures: 1,
      windowStart: app.clock.current,
    });
  });

  it('A3k. um login certo apaga email_ip e não consome as outras cotas', async () => {
    const account = await createLogin();
    const app = authApp();
    const ip = randomIp();
    await statuses(app, 3, account.email, WRONG, ip);

    expect((await app.login(account.email, PASSWORD, { ip })).status).toBe(200);

    await expect(failures(account.email, ip)).resolves.toEqual({
      emailIp: undefined,
      email: 3,
      ip: 3,
    });
  });
});

describe('A3d. limites por e-mail e por IP', () => {
  // Dezenas de tentativas: sem o scrypt, que não é o que está em teste.
  const skipScrypt = () => vi.spyOn(password, 'verify').mockResolvedValue(false);

  it('30 falhas no mesmo e-mail, de IPs diferentes, barram o e-mail em qualquer IP', async () => {
    skipScrypt();
    const email = unknownEmail();
    const app = authApp();
    for (let i = 0; i < LIMITS.email.limit; i++) {
      expect((await app.login(email, WRONG, { ip: randomIp() })).status).toBe(401);
    }

    expect((await app.login(email, WRONG, { ip: randomIp() })).status).toBe(429);
    app.clock.current = later(app.clock.current, 60 * MINUTE);
    expect((await app.login(email, WRONG, { ip: randomIp() })).status).toBe(401);
  });

  it('50 falhas de um IP, com e-mails diferentes, barram o IP', async () => {
    skipScrypt();
    const ip = randomIp();
    const app = authApp();
    for (let i = 0; i < LIMITS.ip.limit; i++) {
      expect((await app.login(unknownEmail(), WRONG, { ip })).status).toBe(401);
    }

    expect((await app.login(unknownEmail(), WRONG, { ip })).status).toBe(429);
    expect((await app.login(unknownEmail(), WRONG, { ip: randomIp() })).status).toBe(401);
  });
});

describe('A3l. IPv6 por /64', () => {
  const hex = () => Math.floor(Math.random() * 0xffff).toString(16);
  const prefix = () => `2001:db8:${hex()}:${hex()}`;

  it('o mesmo /64 soma na mesma chave; outro /64, não', async () => {
    const email = unknownEmail();
    const app = authApp();
    const network = prefix();
    await statuses(app, 3, email, WRONG, `${network}::1`);
    await statuses(app, 2, email, WRONG, `${network}:aaaa:bbbb:cccc:dddd`);

    expect((await app.login(email, WRONG, { ip: `${network}::2` })).status).toBe(429);
    expect((await app.login(email, WRONG, { ip: `${prefix()}::1` })).status).toBe(401);
  });

  it('::ffff:a.b.c.d conta como o IPv4 a.b.c.d', async () => {
    const email = unknownEmail();
    const app = authApp();
    const ip = randomIp();
    await statuses(app, 3, email, WRONG, ip);
    await statuses(app, 2, email, WRONG, `::ffff:${ip}`);

    expect((await app.login(email, WRONG, { ip })).status).toBe(429);
  });
});

describe('limpeza', () => {
  it('apaga só o que teve a janela vencida há mais de 1 dia', async () => {
    // Datas antigas: a varredura é global e não pode alcançar as linhas de outros testes.
    const now = new Date('2000-01-10T00:00:00Z');
    const hours = (n: number) => later(now, -n * 60 * MINUTE);
    const [old, recent] = [`teste:${newId()}`, `teste:${newId()}`];
    await getDb()
      .insertInto('authThrottle')
      .values([
        { key: old, windowStart: hours(26), failures: 1 },
        { key: recent, windowStart: hours(24), failures: 1 },
      ])
      .execute();

    await throttle.cleanupExpired(now);

    await expect(throttleRow(old)).resolves.toBeUndefined();
    await expect(throttleRow(recent)).resolves.toBeDefined();
  });
});

describe('reserveCharges (pedidos/base-do-checkout: B1, B2)', () => {
  const now = new Date('2026-01-01T12:00:00Z');
  const charge = (key: string, limit: number) => ({ key, limit, windowSeconds: 3600 });

  it('B1. uma chave no limite → 429, e a outra não é cobrada', async () => {
    const full = `test:${newId()}`;
    const other = `test:${newId()}`;
    await throttle.reserveCharges([charge(full, 1)], now);

    await expect(
      throttle.reserveCharges([charge(full, 1), charge(other, 5)], now),
    ).rejects.toMatchObject({ code: 'too_many_attempts' });

    expect((await throttleRow(full))?.failures).toBe(1);
    expect(await throttleRow(other)).toBeUndefined();
  });

  it('B2. duas chaves abaixo do limite → as duas cobradas uma vez', async () => {
    const a = `test:${newId()}`;
    const b = `test:${newId()}`;

    await throttle.reserveCharges([charge(a, 5), charge(b, 5)], now);

    expect((await throttleRow(a))?.failures).toBe(1);
    expect((await throttleRow(b))?.failures).toBe(1);
  });
});
