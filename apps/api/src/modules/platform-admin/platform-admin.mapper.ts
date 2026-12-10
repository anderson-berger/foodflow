// Linha do banco para o contrato (spec 010, seção 6).
import type {
  InviteLink,
  PlatformAuditEntry,
  PlatformTenant,
  PlatformTenantDetail,
  StoreModel,
  TenantSituation,
  SupportState,
} from '@foodflow/contracts';
import type { TenantWithHost } from '../../platform/db/global-repos/tenants.repo.js';
import type { AppConfig } from '../../platform/config.js';
import type { AuditRow } from '../../platform/auth/audit.repo.js';
import type { InvitePurpose } from '../../platform/auth/invites.repo.js';
import { inviteUrl } from '../../platform/auth/invites.js';

type AppEnvName = AppConfig['env'];

/** Porta da loja no ambiente local: a do `npm run dev` (tools/dev.ts) e a do e2e (e2e/serve.ts). */
export const LOCAL_STORE_PORT = 9002;

/**
 * A loja é https em stage e prod; local e teste não têm certificado.
 * Em local, a loja não está na porta 80: sem a porta, o "Abrir loja" não abre nada.
 */
export function storeUrl(env: AppEnvName, host: string): string {
  if (env === 'stage' || env === 'prod') return `https://${host}`;
  return env === 'local' ? `http://${host}:${LOCAL_STORE_PORT}` : `http://${host}`;
}

export function toPlatformTenant(
  row: TenantWithHost,
  env: AppEnvName,
  situation: TenantSituation,
): PlatformTenant {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    status: row.status === 'suspended' ? 'suspended' : 'active',
    plan: row.plan,
    storeModel: row.storeModel as StoreModel,
    storeUrl: storeUrl(env, row.host),
    createdAt: row.createdAt.toISOString(),
    situation,
  };
}

export function toAuditEntry(row: AuditRow): PlatformAuditEntry {
  return {
    id: row.id,
    action: row.action,
    operatorName: row.operatorName,
    details: row.details as Record<string, unknown>,
    at: row.at.toISOString(),
  };
}

export function toDetail(
  row: TenantWithHost,
  env: AppEnvName,
  situation: TenantSituation,
  owner: PlatformTenantDetail['owner'],
  audit: AuditRow[],
  support: SupportState,
): PlatformTenantDetail {
  return {
    ...toPlatformTenant(row, env, situation),
    notes: row.notes,
    owner,
    audit: audit.map(toAuditEntry),
    support,
  };
}

export function toInviteLink(
  adminUrl: string,
  invite: { token: string; expiresAt: Date; purpose: InvitePurpose },
): InviteLink {
  return {
    url: inviteUrl(adminUrl, invite.token),
    purpose: invite.purpose,
    expiresAt: invite.expiresAt.toISOString(),
  };
}
