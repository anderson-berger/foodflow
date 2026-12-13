// Casos de uso de Unidades: o gabarito dos módulos (spec 000, 10.4).
// A permissão é checada na rota; o escopo de unidade, aqui. Uma transação por caso de uso,
// e o evento entra na mesma transação do fato. Nada de HTTP neste arquivo.
import type {
  CreateUnitInput,
  OpeningStatus,
  PublicStore,
  Unit,
  UpdateUnitInput,
} from '@foodflow/contracts';
import { currentShiftEnd, openingState } from '@foodflow/opening-hours';
import { inUnitScope } from '../../platform/authz/unit-scope.js';
import { tenantTimeZone } from '../../platform/db/global-repos/tenant-time-zone.js';
import { withTenant, type TenantTx } from '../../platform/db/with-tenant.js';
import { AppError } from '../../platform/http/errors.js';
import { resolvePublicTenant } from '../../platform/http/public-tenant.js';
import type { ServiceContext } from '../../platform/http/service-context.js';
import { newId } from '../../platform/ids.js';
import { outbox } from '../../platform/outbox/append.js';
import { findPublicAppearance } from '../appearance/index.js';
import { findFeaturedCoupon } from '../coupons/index.js';
import { toAddressColumns } from './units.address.js';
import { unitStatusChanged } from './units.events.js';
import { toOpeningStatus, toPublicUnit, toUnit } from './units.mapper.js';
import { toShift } from './units.operation.mapper.js';
import * as operationRepo from './units.operation.repository.js';
import { unitsRepo, type UnitRow } from './units.repository.js';

/** O estado de uma unidade: os turnos dela, o fuso do restaurante e o relógio do banco. */
async function statusOf(
  tx: TenantTx,
  row: UnitRow,
  timeZone: string,
  now: Date,
): Promise<OpeningStatus> {
  const shifts = (await operationRepo.listShifts(tx, row.id)).map(toShift);
  return toOpeningStatus(openingState(shifts, timeZone, now, row.pausedUntil), timeZone);
}

export async function listUnits(ctx: ServiceContext): Promise<Unit[]> {
  const timeZone = await tenantTimeZone(ctx.tenantId);
  return withTenant(ctx, async (tx) => {
    const now = await unitsRepo.dbNow(tx);
    const units: Unit[] = [];
    for (const row of await unitsRepo.list(tx, ctx.unitScope)) {
      units.push(toUnit(row, await statusOf(tx, row, timeZone, now)));
    }
    return units;
  });
}

export async function getUnit(ctx: ServiceContext, unitId: string): Promise<Unit> {
  const timeZone = await tenantTimeZone(ctx.tenantId);
  return withTenant(ctx, async (tx) => {
    const unit = await unitsRepo.findById(tx, unitId);
    if (!unit || !inUnitScope(ctx, unit.id)) throw new AppError('not_found');
    return toUnit(unit, await statusOf(tx, unit, timeZone, await unitsRepo.dbNow(tx)));
  });
}

export async function createUnit(ctx: ServiceContext, input: CreateUnitInput): Promise<Unit> {
  const timeZone = await tenantTimeZone(ctx.tenantId);
  return withTenant(ctx, async (tx) => {
    const row = await unitsRepo.insert(tx, {
      id: newId(),
      name: input.name,
      phone: input.phone,
      ...toAddressColumns(input.address),
    });
    return toUnit(row, await statusOf(tx, row, timeZone, await unitsRepo.dbNow(tx)));
  });
}

export async function updateUnit(
  ctx: ServiceContext,
  unitId: string,
  { version, address, ...changes }: UpdateUnitInput,
): Promise<Unit> {
  const timeZone = await tenantTimeZone(ctx.tenantId);
  return withTenant(ctx, async (tx) => {
    // Antes do update: fora do escopo, nada é gravado.
    if (!inUnitScope(ctx, unitId)) throw new AppError('not_found');
    const updated = await unitsRepo.update(tx, unitId, version, {
      ...changes,
      // address ausente não mexe no endereço; nulo limpa tudo.
      ...(address !== undefined && toAddressColumns(address)),
    });
    if (updated) {
      return toUnit(updated, await statusOf(tx, updated, timeZone, await unitsRepo.dbNow(tx)));
    }
    // Nenhuma linha mudou: ou a versão é antiga, ou a unidade não existe neste tenant.
    const exists = await unitsRepo.findById(tx, unitId);
    throw new AppError(exists ? 'version_conflict' : 'not_found');
  });
}

/**
 * Pausar (close): grava paused_until = fim do turno atual. Fora de turno, 422.
 * Retomar (open): grava null. Os dois só gravam e geram evento se o estado mudar (decisão 93).
 */
async function setUnitPaused(ctx: ServiceContext, unitId: string, pause: boolean): Promise<Unit> {
  const timeZone = await tenantTimeZone(ctx.tenantId);
  return withTenant(ctx, async (tx) => {
    // A trava impede que duas chamadas simultâneas gerem dois eventos.
    const unit = await unitsRepo.findForUpdate(tx, unitId);
    if (!unit || !inUnitScope(ctx, unit.id)) throw new AppError('not_found');
    const now = await unitsRepo.dbNow(tx);
    const alreadyPaused = unit.pausedUntil !== null && unit.pausedUntil > now;

    let pausedUntil: Date | null = null;
    if (pause) {
      const shifts = (await operationRepo.listShifts(tx, unitId)).map(toShift);
      const shiftEnd = currentShiftEnd(shifts, timeZone, now);
      if (shiftEnd === null) throw new AppError('unit_not_in_shift');
      pausedUntil = shiftEnd;
    }
    if (alreadyPaused === pause) return toUnit(unit, await statusOf(tx, unit, timeZone, now));

    const updated = await unitsRepo.setPausedUntil(tx, unitId, pausedUntil);
    const status = await statusOf(tx, updated, timeZone, now);
    await outbox.append(
      tx,
      unitStatusChanged({ id: updated.id, isOpen: status.open }, ctx.accountId),
      ctx.clock,
    );
    return toUnit(updated, status);
  });
}

export const openUnit = (ctx: ServiceContext, unitId: string) => setUnitPaused(ctx, unitId, false);
export const closeUnit = (ctx: ServiceContext, unitId: string) => setUnitPaused(ctx, unitId, true);

/** Leitura da loja, sem sessão: o host decide o tenant. */
export async function getPublicStore(host: string): Promise<PublicStore> {
  const { tenantId, tenantName } = await resolvePublicTenant(host);
  const timeZone = await tenantTimeZone(tenantId);
  const { units, appearance, featuredCoupon } = await withTenant(
    { tenantId, accountId: null },
    async (tx) => {
      const now = await unitsRepo.dbNow(tx);
      const result: PublicStore['units'] = [];
      for (const row of await unitsRepo.listAll(tx)) {
        const shifts = await operationRepo.listShifts(tx, row.id);
        const status = toOpeningStatus(
          openingState(shifts.map(toShift), timeZone, now, row.pausedUntil),
          timeZone,
        );
        result.push(
          toPublicUnit(row, status, {
            shifts,
            settings: await operationRepo.findSettings(tx, row.id),
            neighborhoods: await operationRepo.listNeighborhoods(tx, row.id),
          }),
        );
      }
      return {
        units: result,
        appearance: await findPublicAppearance(tx),
        featuredCoupon: await findFeaturedCoupon(tx, now, timeZone),
      };
    },
  );
  return { storeName: tenantName, units, appearance, featuredCoupon };
}
