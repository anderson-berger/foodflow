// Tentativas simultâneas (spec 000, seção 15: A3h, A3j). Pool maior: várias conexões de verdade.
import { sql } from 'kysely';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { testConfig } from '../../../../test/http.js';
import { closeDb, getDb, initDb } from '../../db/kysely.js';
import { newId } from '../../ids.js';
import { password } from '../password.js';
import { throttle } from '../throttle.js';
import { authApp, createLogin, failures, randomIp, WRONG } from './helpers.js';

beforeAll(async () => {
  await closeDb();
  initDb({ ...testConfig().db, max: 10 });
});

describe('concorrência no limite de tentativas', () => {
  it('o pool permite conexões simultâneas', async () => {
    const pid = () =>
      sql<{ pid: number }>`select pg_backend_pid() as pid, pg_sleep(0.1)`.execute(getDb());
    const [a, b] = await Promise.all([pid(), pid()]);
    expect(a.rows[0]!.pid).not.toBe(b.rows[0]!.pid);
  });

  it('A3h. duas falhas simultâneas na mesma chave somam 2', async () => {
    const now = new Date('2026-01-01T12:00:00Z');

    // Repete para a corrida ter chance de aparecer.
    for (let round = 0; round < 10; round++) {
      const email = `${newId()}@foodflow.test`;
      const ip = randomIp();
      await Promise.all([throttle.reserve(email, ip, now), throttle.reserve(email, ip, now)]);
      await expect(failures(email, ip)).resolves.toEqual({ emailIp: 2, email: 2, ip: 2 });
    }
  });

  it('A3j. 20 tentativas simultâneas: no máximo 5 verificações e 15 respostas 429', async () => {
    const account = await createLogin();
    const { login } = authApp();
    const ip = randomIp();
    const verify = vi.spyOn(password, 'verify');

    const responses = await Promise.all(
      Array.from({ length: 20 }, () => login(account.email, WRONG, { ip })),
    );

    const statuses = responses.map((r) => r.status).sort();
    expect(statuses).toEqual([...Array<number>(5).fill(401), ...Array<number>(15).fill(429)]);
    expect(verify).toHaveBeenCalledTimes(5);
    await expect(failures(account.email, ip)).resolves.toEqual({ emailIp: 5, email: 5, ip: 5 });
    verify.mockRestore();
  }, 30_000);
});
