// Casos de uso de Unidades: o gabarito dos módulos (spec 000, 10.4).
// A permissão é checada na rota; o escopo de unidade, aqui. Uma transação por caso de uso,
// e o evento entra na mesma transação do fato. Nada de HTTP neste arquivo.
import type { CreateUnitInput, PublicStore, Unit, UpdateUnitInput } from '@foodflow/contracts';
import { inUnitScope } from '../../platform/authz/unit-scope.js';
import { tenantDomainsRepo } from '../../platform/db/global-repos/tenant-domains.repo.js';
import { tenantsRepo } from '../../platform/db/global-repos/tenants.repo.js';
import { withTenant } from '../../platform/db/with-tenant.js';
import { AppError } from '../../platform/http/errors.js';
import type { ServiceContext } from '../../platform/http/service-context.js';
import { newId } from '../../platform/ids.js';
import { outbox } from '../../platform/outbox/append.js';
import { unitStatusChanged } from './units.events.js';
import { toPublicUnit, toUnit } from './units.mapper.js';
import { unitsRepo } from './units.repository.js';

export function listUnits(ctx: ServiceContext): Promise<Unit[]> {
  return withTenant(ctx, async (tx) => (await unitsRepo.list(tx, ctx.unitScope)).map(toUnit));
}

export function getUnit(ctx: ServiceContext, unitId: string): Promise<Unit> {
  return withTenant(ctx, async (tx) => {
    const unit = await unitsRepo.findById(tx, unitId);
    if (!unit || !inUnitScope(ctx, unit.id)) throw new AppError('not_found');
    return toUnit(unit);
  });
}

export function createUnit(ctx: ServiceContext, input: CreateUnitInput): Promise<Unit> {
  return withTenant(ctx, async (tx) =>
    toUnit(await unitsRepo.insert(tx, { id: newId(), ...input })),
  );
}

export function updateUnit(
  ctx: ServiceContext,
  unitId: string,
  { version, ...changes }: UpdateUnitInput,
): Promise<Unit> {
  return withTenant(ctx, async (tx) => {
    // Antes do update: fora do escopo, nada é gravado.
    if (!inUnitScope(ctx, unitId)) throw new AppError('not_found');
    const updated = await unitsRepo.update(tx, unitId, version, changes);
    if (updated) return toUnit(updated);
    // Nenhuma linha mudou: ou a versão é antiga, ou a unidade não existe neste tenant.
    const exists = await unitsRepo.findById(tx, unitId);
    throw new AppError(exists ? 'version_conflict' : 'not_found');
  });
}

/** Idempotente: só grava e gera evento se o estado mudar. Não exige nem altera o version. */
function setUnitOpen(ctx: ServiceContext, unitId: string, isOpen: boolean): Promise<Unit> {
  return withTenant(ctx, async (tx) => {
    // A trava impede que duas chamadas simultâneas gerem dois eventos.
    const unit = await unitsRepo.findForUpdate(tx, unitId);
    if (!unit || !inUnitScope(ctx, unit.id)) throw new AppError('not_found');
    if (unit.isOpen === isOpen) return toUnit(unit);
    const updated = await unitsRepo.setOpen(tx, unitId, isOpen);
    await outbox.append(tx, unitStatusChanged(updated, ctx.accountId), ctx.clock);
    return toUnit(updated);
  });
}

export const openUnit = (ctx: ServiceContext, unitId: string) => setUnitOpen(ctx, unitId, true);
export const closeUnit = (ctx: ServiceContext, unitId: string) => setUnitOpen(ctx, unitId, false);

/** Leitura da loja, sem sessão: o host decide o tenant. */
export async function getPublicStore(host: string): Promise<PublicStore> {
  // As tabelas globais são lidas antes da transação, nunca dentro dela (6.1).
  const domain = await tenantDomainsRepo.findByHost(host);
  const tenant = domain && (await tenantsRepo.findById(domain.tenantId));
  // Suspenso responde como inexistente: a loja não conta o motivo.
  if (!tenant || tenant.status !== 'active') throw new AppError('not_found');
  const units = await withTenant({ tenantId: tenant.id, accountId: null }, (tx) =>
    unitsRepo.listAll(tx),
  );
  return { storeName: tenant.name, units: units.map(toPublicUnit) };
}
