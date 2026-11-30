// Rotas públicas da loja: o host decide o tenant (spec 000, 10.3).
import { tenantDomainsRepo } from '../db/global-repos/tenant-domains.repo.js';
import { tenantsRepo } from '../db/global-repos/tenants.repo.js';
import { AppError } from './errors.js';

/**
 * Lê tabelas globais: chame antes de abrir a transação do tenant, nunca dentro dela
 * (spec 000, 6.1).
 */
export async function resolvePublicTenant(
  host: string,
): Promise<{ tenantId: string; tenantName: string }> {
  const domain = await tenantDomainsRepo.findByHost(host);
  const tenant = domain && (await tenantsRepo.findById(domain.tenantId));
  // Suspenso responde como inexistente: a loja não conta o motivo.
  if (!tenant || tenant.status !== 'active') throw new AppError('not_found');
  return { tenantId: tenant.id, tenantName: tenant.name };
}
