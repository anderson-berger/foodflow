// Restaurantes da plataforma (spec 010, 4.2 e seção 7). Toda mudança e a auditoria dela
// valem na mesma transação (A5).
import {
  CreateTenantInput,
  SLUG_RESERVED_ISSUE,
  type CreateTenantResult,
  type InviteLink,
  type PlatformTenant,
  type PlatformTenantDetail,
  type PlatformTenantListQuery,
  type PlatformTenantPage,
  type SupportState,
  type UpdateTenantInput,
} from '@foodflow/contracts';
import { auditRepo } from '../../platform/auth/audit.repo.js';
import { membershipsRepo } from '../../platform/auth/memberships.repo.js';
import { invitesRepo, type InvitePurpose } from '../../platform/auth/invites.repo.js';
import { password } from '../../platform/auth/password.js';
import type { Clock } from '../../platform/clock.js';
import type { AppConfig } from '../../platform/config.js';
import { accountsRepo } from '../../platform/db/global-repos/accounts.repo.js';
import { tenantDomainsRepo } from '../../platform/db/global-repos/tenant-domains.repo.js';
import { searchKey, tenantsRepo } from '../../platform/db/global-repos/tenants.repo.js';
import { withTenant } from '../../platform/db/with-tenant.js';
import { AppError } from '../../platform/http/errors.js';
import { newId } from '../../platform/ids.js';
import { insertFirstUnit } from '../units/index.js';
import { toDetail, toInviteLink, toPlatformTenant } from './platform-admin.mapper.js';
import {
  activateSupport,
  disableSupport,
  findMembership,
  findOwner,
} from './platform-admin.repository.js';
import { tenantSituation } from './platform-admin.situation.js';

export type CreateTenantRequest = {
  [K in keyof CreateTenantInput]?: unknown;
} & {
  /** Nulo: CLI, sem auditoria nem convite. */
  operatorAccountId: string | null;
  /** Só o CLI e o dev:seed. Sem ele, a conta nova fica sem senha e recebe convite. */
  ownerPassword?: (() => Promise<string>) | undefined;
};

export interface CreateTenantDeps {
  clock: Clock;
  storeBaseDomain: string;
  /** Nulo: sem convite (CLI). */
  adminUrl: string | null;
  env: AppConfig['env'];
}

export interface CreatedTenantDetail extends CreateTenantResult {
  ownerAccountId: string;
  membershipId: string;
  unitId: string;
  reusedAccount: boolean;
  ownerHasPassword: boolean;
}

const MAX_PASSWORD_LENGTH = 200;
const AUDIT_PAGE = 50;

function parseInput(request: CreateTenantRequest): CreateTenantInput {
  const parsed = CreateTenantInput.safeParse(request);
  if (parsed.success) return parsed.data;
  const issues = parsed.error.issues;
  const others = issues.filter((i) => i.message !== SLUG_RESERVED_ISSUE);
  if (others.length === 0) {
    throw new AppError('slug_reserved', [{ path: 'slug', issue: 'reserved' }]);
  }
  throw new AppError(
    'validation_failed',
    others.map((i) => ({ path: i.path.map(String).join('.'), issue: i.code })),
  );
}

const CONFLICTING_CONSTRAINTS = ['tenants_slug_key', 'tenant_domains_pkey'];

function isSlugConflict(err: unknown): boolean {
  const { code, constraint } = err as { code?: string; constraint?: string };
  return (
    code === '23505' && constraint !== undefined && CONFLICTING_CONSTRAINTS.includes(constraint)
  );
}

export async function createTenant(
  request: CreateTenantRequest,
  deps: CreateTenantDeps,
): Promise<CreatedTenantDetail> {
  const { slug, name, plan, storeModel, notes, ownerName, ownerEmail } = parseInput(request);
  const { operatorAccountId, ownerPassword } = request;

  // A checagem prévia dá a resposta amigável; a garantia é o unique do banco (abaixo).
  if (await tenantsRepo.findBySlug(slug)) throw new AppError('slug_taken');

  // Só para decidir a conta e o convite; a gravação é toda na transação.
  const existing = await accountsRepo.findByEmail(ownerEmail);
  let newAccount: { id: string; passwordHash: string | null } | undefined;
  if (!existing) {
    let passwordHash: string | null = null;
    if (ownerPassword) {
      const plain = await ownerPassword();
      if (plain.length > MAX_PASSWORD_LENGTH) {
        throw new AppError('validation_failed', [{ path: 'ownerPassword', issue: 'too_big' }]);
      }
      passwordHash = await password.hash(plain);
    }
    newAccount = { id: newId(), passwordHash };
  }
  const accountId = existing?.id ?? newAccount!.id;
  const hasPassword = existing ? existing.passwordHash !== null : newAccount!.passwordHash !== null;
  const inviteBy =
    !hasPassword && operatorAccountId !== null && deps.adminUrl !== null
      ? { operatorAccountId, adminUrl: deps.adminUrl }
      : null;

  const tenantId = newId();
  const membershipId = newId();
  const host = `${slug}.${deps.storeBaseDomain}`.toLowerCase();
  const now = deps.clock.now();

  try {
    return await withTenant({ tenantId, accountId: null }, async (tx) => {
      const tenant = await tenantsRepo.insert(
        { id: tenantId, slug, name, plan, storeModel, notes },
        tx,
      );
      const unitId = await insertFirstUnit(tx, name);
      await tenantDomainsRepo.insert({ host, tenantId, kind: 'platform' }, tx);
      if (newAccount) {
        await accountsRepo.insert(
          {
            id: accountId,
            email: ownerEmail,
            name: ownerName,
            passwordHash: newAccount.passwordHash,
          },
          tx,
        );
      }
      await tx
        .insertInto('tenantMemberships')
        .values({ id: membershipId, tenantId, accountId, role: 'owner' })
        .execute();

      let invite: CreateTenantResult['invite'] = null;
      if (inviteBy) {
        const purpose: InvitePurpose = 'first_access';
        const created = await invitesRepo.create(tx, {
          accountId,
          purpose,
          createdBy: inviteBy.operatorAccountId,
          now,
        });
        invite = toInviteLink(inviteBy.adminUrl, { ...created, purpose });
      }
      if (operatorAccountId !== null) {
        // Nunca o token nem o link (spec 010, seção 10).
        await auditRepo.append(tx, {
          operatorAccountId,
          tenantId,
          action: 'tenant.create',
          details: { slug, name, plan, storeModel, ownerEmail },
        });
      }
      return {
        tenant: toPlatformTenant(
          { ...tenant, host },
          deps.env,
          await tenantSituation(tx, tenant, deps.clock),
        ),
        invite,
        ownerAccountId: accountId,
        membershipId,
        unitId,
        reusedAccount: existing !== undefined,
        ownerHasPassword: hasPassword,
      };
    });
  } catch (err) {
    if (isSlugConflict(err)) throw new AppError('slug_taken');
    throw err;
  }
}

/** A situação custa um `withTenant` por restaurante: só a da página é calculada (decisão 204). */
export async function listTenants(
  query: PlatformTenantListQuery,
  env: AppConfig['env'],
  clock: Clock,
): Promise<PlatformTenantPage> {
  const { page, pageSize } = query;
  const term = query.q ? searchKey(query.q) : undefined;
  const { rows, total } = await tenantsRepo.page({
    term,
    limit: pageSize,
    offset: (page - 1) * pageSize,
  });
  const items: PlatformTenant[] = [];
  for (const row of rows) {
    const situation = await withTenant({ tenantId: row.id, accountId: null }, (tx) =>
      tenantSituation(tx, row, clock),
    );
    items.push(toPlatformTenant(row, env, situation));
  }
  return { items, total, page, pageSize };
}

export async function getTenant(
  id: string,
  operatorAccountId: string,
  deps: { env: AppConfig['env']; adminUrl: string; clock: Clock },
): Promise<PlatformTenantDetail> {
  return withTenant({ tenantId: id, accountId: null }, async (tx) => {
    const row = await tenantsRepo.findWithHost(id, tx);
    if (!row) throw new AppError('not_found');
    const owner = await findOwner(tx, id);
    const audit = await auditRepo.listByTenant(tx, id, AUDIT_PAGE);
    const membership = await findMembership(tx, id, operatorAccountId);
    const support = {
      active: membership?.role === 'support' && membership.status === 'active',
      adminUrl: deps.adminUrl,
    };
    const situation = await tenantSituation(tx, row, deps.clock);
    return toDetail(
      row,
      deps.env,
      situation,
      owner && { name: owner.name, email: owner.email },
      audit,
      support,
    );
  });
}

/** S1, S2 e S4: liga o vínculo de suporte da conta do operador. */
export async function enterSupport(
  operatorAccountId: string,
  id: string,
  adminUrl: string,
): Promise<SupportState> {
  return withTenant({ tenantId: id, accountId: null }, async (tx) => {
    const tenant = await tenantsRepo.findById(id, tx);
    if (!tenant) throw new AppError('not_found');
    // S4: restaurante suspenso bloqueia também o suporte.
    if (tenant.status !== 'active') throw new AppError('invalid_status');
    const existing = await findMembership(tx, id, operatorAccountId);
    if (existing && existing.role !== 'support') throw new AppError('already_member');
    if (existing?.status === 'active') return { active: true, adminUrl };
    if (existing) {
      if (!(await activateSupport(tx, existing.id))) return { active: true, adminUrl };
    } else {
      await tx
        .insertInto('tenantMemberships')
        .values({ id: newId(), tenantId: id, accountId: operatorAccountId, role: 'support' })
        .execute();
    }
    await auditRepo.append(tx, {
      operatorAccountId,
      tenantId: id,
      action: 'support.enter',
      details: {},
    });
    return { active: true, adminUrl };
  });
}

/** S3: desliga o vínculo. Sem estar em suporte, não faz nada e não audita. */
export async function leaveSupport(
  operatorAccountId: string,
  id: string,
  adminUrl: string,
): Promise<SupportState> {
  return withTenant({ tenantId: id, accountId: null }, async (tx) => {
    if (!(await tenantsRepo.findById(id, tx))) throw new AppError('not_found');
    if (await disableSupport(tx, id, operatorAccountId)) {
      await auditRepo.append(tx, {
        operatorAccountId,
        tenantId: id,
        action: 'support.leave',
        details: {},
      });
    }
    return { active: false, adminUrl };
  });
}

/**
 * A6: desliga todos os vínculos `support` ativos da conta, em todos os restaurantes
 * (inclusive os suspensos), e audita cada um. Devolve quantos desligou.
 */
export async function disableSupportOfAccount(accountId: string): Promise<number> {
  let count = 0;
  for (const tenantId of await membershipsRepo.listActiveSupportTenantIds(accountId)) {
    await withTenant({ tenantId, accountId: null }, async (tx) => {
      if (await disableSupport(tx, tenantId, accountId)) {
        await auditRepo.append(tx, {
          operatorAccountId: accountId,
          tenantId,
          action: 'support.leave',
          details: { reason: 'operator.revoke' },
        });
        count += 1;
      }
    });
  }
  return count;
}

/** S3 pela faixa do admin: só o papel `support` sai, e o operador é o autor da auditoria. */
export async function leaveSupportFromAdmin(auth: {
  tenantId: string;
  accountId: string;
  role: string;
}): Promise<void> {
  if (auth.role !== 'support') throw new AppError('forbidden');
  await withTenant({ tenantId: auth.tenantId, accountId: auth.accountId }, async (tx) => {
    if (await disableSupport(tx, auth.tenantId, auth.accountId)) {
      await auditRepo.append(tx, {
        operatorAccountId: auth.accountId,
        tenantId: auth.tenantId,
        action: 'support.leave',
        details: {},
      });
    }
  });
}

/** Outro link para o dono: o primeiro venceu ou ele esqueceu a senha (I2 a I4). */
export async function createOwnerInvite(
  operatorAccountId: string,
  id: string,
  deps: { clock: Clock; adminUrl: string },
): Promise<InviteLink> {
  const now = deps.clock.now();
  return withTenant({ tenantId: id, accountId: null }, async (tx) => {
    const owner = await findOwner(tx, id);
    if (!owner) throw new AppError('not_found');
    const account = await tx
      .selectFrom('accounts')
      .select('passwordHash')
      .where('id', '=', owner.accountId)
      .executeTakeFirstOrThrow();
    const purpose: InvitePurpose =
      account.passwordHash === null ? 'first_access' : 'password_reset';
    const created = await invitesRepo.create(tx, {
      accountId: owner.accountId,
      purpose,
      createdBy: operatorAccountId,
      now,
    });
    // Nunca o token nem o link (spec 010, seção 10).
    await auditRepo.append(tx, {
      operatorAccountId,
      tenantId: id,
      action: 'invite.create',
      details: { purpose, accountId: owner.accountId },
    });
    return toInviteLink(deps.adminUrl, { ...created, purpose });
  });
}

const EDITABLE = ['name', 'plan', 'storeModel', 'notes'] as const;

export async function updateTenant(
  operatorAccountId: string,
  id: string,
  patch: UpdateTenantInput,
  env: AppConfig['env'],
  clock: Clock,
): Promise<PlatformTenant> {
  return withTenant({ tenantId: id, accountId: null }, async (tx) => {
    const before = await tenantsRepo.findWithHost(id, tx);
    if (!before) throw new AppError('not_found');
    await tenantsRepo.update(tx, id, patch);
    const after = (await tenantsRepo.findWithHost(id, tx))!;
    // Só os campos enviados, com o antes e o depois (R6).
    const sent = EDITABLE.filter((key) => patch[key] !== undefined);
    await auditRepo.append(tx, {
      operatorAccountId,
      tenantId: id,
      action: 'tenant.update',
      details: {
        before: Object.fromEntries(sent.map((key) => [key, before[key]])),
        after: Object.fromEntries(sent.map((key) => [key, after[key]])),
      },
    });
    return toPlatformTenant(after, env, await tenantSituation(tx, after, clock));
  });
}

async function changeStatus(
  operatorAccountId: string,
  id: string,
  change: {
    from: 'active' | 'suspended';
    to: 'active' | 'suspended';
    action: 'tenant.suspend' | 'tenant.reactivate';
  },
  env: AppConfig['env'],
  clock: Clock,
): Promise<PlatformTenant> {
  return withTenant({ tenantId: id, accountId: null }, async (tx) => {
    const changed = await tenantsRepo.setStatus(tx, id, change.from, change.to);
    const row = await tenantsRepo.findWithHost(id, tx);
    if (!row) throw new AppError('not_found');
    if (!changed) throw new AppError('invalid_status');
    await auditRepo.append(tx, {
      operatorAccountId,
      tenantId: id,
      action: change.action,
      details: { from: change.from, to: change.to },
    });
    return toPlatformTenant(row, env, await tenantSituation(tx, row, clock));
  });
}

export const suspendTenant = (
  operatorAccountId: string,
  id: string,
  env: AppConfig['env'],
  clock: Clock,
) =>
  changeStatus(
    operatorAccountId,
    id,
    { from: 'active', to: 'suspended', action: 'tenant.suspend' },
    env,
    clock,
  );

export const reactivateTenant = (
  operatorAccountId: string,
  id: string,
  env: AppConfig['env'],
  clock: Clock,
) =>
  changeStatus(
    operatorAccountId,
    id,
    { from: 'suspended', to: 'active', action: 'tenant.reactivate' },
    env,
    clock,
  );
