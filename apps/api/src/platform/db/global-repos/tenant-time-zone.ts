// O fuso do restaurante (spec 005, D3). Lê tabela global: chame antes de abrir a transação do tenant.
import { AppError } from '../../http/errors.js';
import { tenantsRepo } from './tenants.repo.js';

export async function tenantTimeZone(tenantId: string): Promise<string> {
  const tenant = await tenantsRepo.findById(tenantId);
  if (!tenant) throw new AppError('not_found');
  return tenant.timeZone;
}
