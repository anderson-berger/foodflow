// Cliente HTTP dos testes de auth. O banco não é limpo entre execuções e o relógio falso
// parte sempre da mesma data: cada teste usa e-mails novos e IPs aleatórios.
import { randomInt } from 'node:crypto';
import { sql } from 'kysely';
import { addMembership, createAccount, createTenant } from '../../../../test/factories.js';
import { createTestApp } from '../../../../test/http.js';
import type { AppConfig } from '../../config.js';
import { accountsRepo } from '../../db/global-repos/accounts.repo.js';
import { getDb } from '../../db/kysely.js';
import { route } from '../../http/route.js';
import type { Logger } from '../../log.js';
import { password } from '../password.js';
import { LIMITS, throttleKeys } from '../throttle.js';

export const ORIGIN = 'http://localhost:9000';
export const PASSWORD = 'senha-correta-123';
export const WRONG = 'senha-errada-123';

export const randomIp = () => `10.${randomInt(256)}.${randomInt(256)}.${randomInt(1, 255)}`;

// Um hash só para o arquivo: o scrypt é lento de propósito.
let passwordHash: Promise<string> | undefined;

export async function createLogin() {
  passwordHash ??= password.hash(PASSWORD);
  const account = await createAccount();
  await accountsRepo.updatePasswordHash(account.id, await passwordHash);
  return { id: account.id, email: account.email, name: account.name };
}

export async function createMember(...roles: Parameters<typeof addMembership>[2][]) {
  const account = await createLogin();
  const memberships = [];
  for (const role of roles) {
    const tenant = await createTenant();
    const membershipId = await addMembership(tenant.id, account.id, role);
    memberships.push({ tenant, membershipId });
  }
  return { account, memberships };
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH';
  body?: unknown;
  ip?: string;
  cookie?: string;
  /** Um valor undefined remove o header padrão. */
  headers?: Record<string, string | undefined>;
}

export function authApp(options: { config?: Partial<AppConfig>; logger?: Logger } = {}) {
  const { app, clock } = createTestApp(options);
  // Rota de teste sob /api/staff/*, para exercitar o tenantContext.
  route(app, { method: 'get', path: '/staff/ping', permission: 'units.read' }, {}, (c) =>
    c.json(c.get('auth')),
  );

  async function request(path: string, options: RequestOptions = {}) {
    const method = options.method ?? 'GET';
    const headers = Object.fromEntries(
      Object.entries({
        ...(method !== 'GET' ? { origin: ORIGIN, 'content-type': 'application/json' } : {}),
        cookie: options.cookie,
        ...options.headers,
      }).filter((entry): entry is [string, string] => entry[1] !== undefined),
    );
    return app.request(
      `/api${path}`,
      {
        method,
        headers,
        ...(options.body === undefined ? {} : { body: JSON.stringify(options.body) }),
      },
      // O que o @hono/node-server entrega; é de onde sai o IP do socket.
      { incoming: { socket: { remoteAddress: options.ip ?? randomIp() } } },
    );
  }

  const login = (email: string, plain = PASSWORD, options: RequestOptions = {}) =>
    request('/auth/login', { method: 'POST', body: { email, password: plain }, ...options });

  /** Faz login e devolve o par nome=valor do cookie. */
  async function signIn(email: string) {
    const res = await login(email);
    if (res.status !== 200) throw new Error(`login falhou: ${res.status}`);
    return res.headers.get('set-cookie')!.split(';')[0]!;
  }

  return { app, clock, request, login, signIn };
}

export async function errorCode(res: Response): Promise<string> {
  return ((await res.json()) as { error: { code: string } }).error.code;
}

export async function throttleRow(key: string) {
  return getDb().selectFrom('authThrottle').selectAll().where('key', '=', key).executeTakeFirst();
}

export async function failures(email: string, ip: string) {
  const keys = throttleKeys(email, ip);
  const rows = await Promise.all([keys.emailIp, keys.email, keys.ip].map(throttleRow));
  const [emailIp, byEmail, byIp] = rows.map((row) => row?.failures);
  return { emailIp, email: byEmail, ip: byIp };
}

export async function sessionsOf(accountId: string) {
  return getDb().selectFrom('sessions').selectAll().where('accountId', '=', accountId).execute();
}

export async function suspendTenant(tenantId: string) {
  await sql`update tenants set status = 'suspended' where id = ${tenantId}`.execute(getDb());
}

export { LIMITS, throttleKeys };
