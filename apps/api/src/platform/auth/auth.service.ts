// Regras de login e de sessão (spec 000, seção 7).
// Todo acesso ao banco é sequencial: nenhum acontece dentro do callback de outro (6.1).
import {
  ROLE_PERMISSIONS,
  type Account,
  type LoginInput,
  type LoginResult,
  type MeResult,
} from '@foodflow/contracts';
import type { Clock } from '../clock.js';
import type { AppName } from '../config.js';
import { accountsRepo } from '../db/global-repos/accounts.repo.js';
import { tenantsRepo, type Tenant } from '../db/global-repos/tenants.repo.js';
import { withAccount } from '../db/with-account.js';
import { withTenant } from '../db/with-tenant.js';
import type { AuthContext, SessionContext } from '../http/context.js';
import { AppError } from '../http/errors.js';
import { newId } from '../ids.js';
import { operatorsRepo } from './operators.repo.js';
import { normalizeIp } from './client-ip.js';
import { SESSION_TTL_SECONDS } from './cookie.js';
import { membershipsRepo } from './memberships.repo.js';
import { password } from './password.js';
import { sessionsRepo } from './sessions.repo.js';
import { throttle } from './throttle.js';
import { hashToken, newToken } from './token.js';

const TOUCH_INTERVAL_MS = 5 * 60 * 1000;
const MAX_USER_AGENT = 500;

export interface LoginContext {
  clock: Clock;
  app: AppName;
  /** IP sem normalizar. */
  ip: string | null;
  userAgent: string | null;
}

const toAccount = ({ id, email, name }: Account): Account => ({ id, email, name });

const listMemberships = (accountId: string) =>
  withAccount(accountId, (tx) => membershipsRepo.listByAccount(tx));

export async function login(
  input: LoginInput,
  { clock, app, ip, userAgent }: LoginContext,
): Promise<{ token: string; result: LoginResult }> {
  const ipKey = normalizeIp(ip);
  // A ordem importa: cobra antes de verificar, senão tentativas em paralelo furam o limite.
  await throttle.reserve(input.email, ipKey, clock.now());

  const account = await accountsRepo.findByEmail(input.email);
  // Com a conta inexistente, verifica contra um hash fixo: o tempo não a denuncia.
  const valid = await password.verify(input.password, account?.passwordHash ?? null);
  if (!account || !valid) throw new AppError('invalid_credentials');

  // A2: conta que não é operador ativo não entra pela origem platform, e a falha conta no throttle.
  if (app === 'platform' && !(await operatorsRepo.isActive(account.id))) {
    throw new AppError('invalid_credentials');
  }

  // P9: só vínculo com restaurante suspenso. Responde antes de criar a sessão.
  const memberships = app === 'platform' ? [] : await listMemberships(account.id);
  if (
    app === 'admin' &&
    memberships.length === 0 &&
    (await withAccount(account.id, (tx) => membershipsRepo.hasActiveInSuspended(tx)))
  ) {
    await throttle.refundOnSuccess(input.email, ipKey);
    throw new AppError('tenant_suspended');
  }

  await throttle.refundOnSuccess(input.email, ipKey);
  if (account.passwordHash !== null && password.needsRehash(account.passwordHash)) {
    await accountsRepo.updatePasswordHash(account.id, await password.rehash(input.password));
  }

  const token = newToken();
  const now = clock.now();
  await sessionsRepo.create({
    id: newId(),
    tokenHash: hashToken(token),
    accountId: account.id,
    app,
    activeTenantId: memberships.length === 1 ? memberships[0]!.tenantId : null,
    userAgent: userAgent?.slice(0, MAX_USER_AGENT) ?? null,
    ip,
    lastSeenAt: now,
    expiresAt: new Date(now.getTime() + SESSION_TTL_SECONDS * 1000),
    revokedAt: null,
  });

  return { token, result: { account: toAccount(account), memberships } };
}

/** Sessão válida do token, com a conta; atualiza last_seen_at no máximo a cada 5 min. */
export async function authenticate(
  token: string | undefined,
  clock: Clock,
): Promise<SessionContext | undefined> {
  if (!token) return undefined;
  const now = clock.now();
  const session = await sessionsRepo.findActiveByTokenHash(hashToken(token), now);
  if (!session) return undefined;
  const account = await accountsRepo.findById(session.accountId);
  if (!account) return undefined;
  if (now.getTime() - session.lastSeenAt.getTime() >= TOUCH_INTERVAL_MS) {
    await sessionsRepo.touch(session.id, now);
  }
  return {
    id: session.id,
    account: toAccount(account),
    app: session.app as AppName,
    activeTenantId: session.activeTenantId,
  };
}

/** Exige empresa ativa e membership ativa; senão devolve undefined. */
export async function resolveTenantAccess(
  session: SessionContext,
): Promise<{ tenant: Tenant; auth: AuthContext } | undefined> {
  const tenantId = session.activeTenantId;
  if (tenantId === null) return undefined;
  // Consulta global antes de abrir a transação.
  const tenant = await tenantsRepo.findById(tenantId);
  if (tenant?.status !== 'active') return undefined;

  const accountId = session.account.id;
  const auth = await withTenant({ tenantId, accountId }, async (tx) => {
    const membership = await membershipsRepo.findActive(tx, accountId);
    if (!membership) return undefined;
    const { id: membershipId, role } = membership;
    const unitScope =
      role === 'owner' || role === 'support'
        ? ('all' as const)
        : await membershipsRepo.listUnitIds(tx, membershipId);
    return { accountId, tenantId, membershipId, role, unitScope };
  });
  return auth && { tenant, auth };
}

export async function selectTenant(session: SessionContext, tenantId: string): Promise<void> {
  if (session.app === 'platform') throw new AppError('unauthenticated');
  const memberships = await listMemberships(session.account.id);
  // Sem membership ativa, a empresa é tratada como inexistente.
  if (!memberships.some((m) => m.tenantId === tenantId)) throw new AppError('not_found');
  await sessionsRepo.setActiveTenant(session.id, tenantId);
}

export async function me(session: SessionContext): Promise<MeResult> {
  const memberships = await listMemberships(session.account.id);
  const access = await resolveTenantAccess(session);
  if (!access) {
    return {
      account: session.account,
      memberships,
      activeTenant: null,
      role: null,
      permissions: [],
      unitScope: null,
    };
  }
  const { tenant, auth } = access;
  return {
    account: session.account,
    memberships,
    activeTenant: { id: tenant.id, name: tenant.name, slug: tenant.slug },
    role: auth.role,
    permissions: [...ROLE_PERMISSIONS[auth.role]],
    unitScope: auth.unitScope === 'all' ? 'all' : [...auth.unitScope],
  };
}

/** Sem sessão ativa, não faz nada: o logout sempre responde 204. */
export async function logout(token: string | undefined, clock: Clock): Promise<void> {
  if (!token) return;
  const now = clock.now();
  const session = await sessionsRepo.findActiveByTokenHash(hashToken(token), now);
  if (session) await sessionsRepo.revoke(session.id, now);
}
