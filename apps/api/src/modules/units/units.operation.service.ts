// Casos de uso do funcionamento da unidade (spec 005, seção 9.1). A permissão é checada na rota;
// o escopo de unidade, aqui, antes de qualquer leitura ou gravação. Uma transação por caso de uso.
import type {
  CreateNeighborhoodInput,
  Neighborhood,
  OfficialNeighborhoodList,
  PixPreviewResult,
  PutUnitSettingsInput,
  PutUnitShiftsInput,
  Shift,
  UnitOperation,
  UnitSettings,
  UpdateNeighborhoodInput,
} from '@foodflow/contracts';
import { openingState, shiftsError } from '@foodflow/opening-hours';
import { normalizePixKey, pixPayload } from '@foodflow/pix';
import { inUnitScope } from '../../platform/authz/unit-scope.js';
import {
  geoNeighborhoodsRepo,
  type GeoNeighborhood,
} from '../../platform/db/global-repos/geo-neighborhoods.repo.js';
import { tenantTimeZone } from '../../platform/db/global-repos/tenant-time-zone.js';
import { withTenant, type TenantTx } from '../../platform/db/with-tenant.js';
import { AppError } from '../../platform/http/errors.js';
import type { ServiceContext } from '../../platform/http/service-context.js';
import { newId } from '../../platform/ids.js';
import { toOpeningStatus } from './units.mapper.js';
import { lockUnitOperation } from './units.operation.lock.js';
import {
  toNeighborhood,
  toSettingsValues,
  toShift,
  toUnitSettings,
} from './units.operation.mapper.js';
import * as repo from './units.operation.repository.js';
import { unitsRepo } from './units.repository.js';

/** Por unidade, contando os inativos (D7): o ReorderInput da 004 aceita até 200 ids. A trava, pega antes, impede duas criações juntas. */
const NEIGHBORHOOD_LIMIT = 200;

/** Fora do escopo ou de outro tenant: 404, antes de qualquer leitura (spec 000, seção 8). */
async function assertUnit(ctx: ServiceContext, tx: TenantTx, unitId: string): Promise<void> {
  if (!inUnitScope(ctx, unitId) || !(await repo.unitExists(tx, unitId))) {
    throw new AppError('not_found');
  }
}

/** Sem acento e sem caixa (D7). */
const nameKey = (name: string): string =>
  name
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();

function assertNameFree(rows: repo.NeighborhoodRow[], name: string, exceptId?: string): void {
  const key = nameKey(name);
  if (rows.some((row) => row.id !== exceptId && nameKey(row.name) === key)) {
    throw new AppError('neighborhood_duplicated');
  }
}

export async function getUnitOperation(
  ctx: ServiceContext,
  unitId: string,
): Promise<UnitOperation> {
  if (!inUnitScope(ctx, unitId)) throw new AppError('not_found');
  const timeZone = await tenantTimeZone(ctx.tenantId);
  return withTenant(ctx, async (tx) => {
    await assertUnit(ctx, tx, unitId);
    const unit = await unitsRepo.findById(tx, unitId);
    const shifts = await repo.listShifts(tx, unitId);
    const now = await unitsRepo.dbNow(tx);
    return {
      status: toOpeningStatus(
        openingState(shifts.map(toShift), timeZone, now, unit?.pausedUntil ?? null),
        timeZone,
      ),
      shifts: shifts.map(toShift),
      settings: toUnitSettings(await repo.findSettings(tx, unitId)),
      neighborhoods: (await repo.listNeighborhoods(tx, unitId)).map(toNeighborhood),
    };
  });
}

// ── Turnos ─────────────────────────────────────────────────────────

export function putUnitShifts(
  ctx: ServiceContext,
  unitId: string,
  { shifts }: PutUnitShiftsInput,
): Promise<Shift[]> {
  if (!inUnitScope(ctx, unitId)) return Promise.reject(new AppError('not_found'));
  return withTenant(ctx, async (tx) => {
    await lockUnitOperation(tx, unitId);
    await assertUnit(ctx, tx, unitId);
    const error = shiftsError(shifts);
    if (error) throw new AppError('shifts_invalid', [{ path: 'shifts', issue: error }]);
    await repo.replaceShifts(
      tx,
      unitId,
      shifts.map((shift) => ({ id: newId(), ...shift })),
    );
    return (await repo.listShifts(tx, unitId)).map(toShift);
  });
}

// ── Configurações ──────────────────────────────────────────────────

/** version 0 cria a linha; senão, precisa bater. Depois: D6, D10 e D11, nessa ordem. */
export function putUnitSettings(
  ctx: ServiceContext,
  unitId: string,
  { version, ...input }: PutUnitSettingsInput,
): Promise<UnitSettings> {
  if (!inUnitScope(ctx, unitId)) return Promise.reject(new AppError('not_found'));
  return withTenant(ctx, async (tx) => {
    await lockUnitOperation(tx, unitId);
    await assertUnit(ctx, tx, unitId);

    const current = await repo.findSettings(tx, unitId);
    if (version === 0 ? current !== undefined : current?.version !== version) {
      throw new AppError('version_conflict');
    }

    // D6
    if (input.deliveryMode === 'off' && !input.pickupEnabled) {
      throw new AppError('no_fulfillment_mode');
    }
    if (input.deliveryMode === 'neighborhoods') {
      const neighborhoods = await repo.listNeighborhoods(tx, unitId);
      if (!neighborhoods.some((n) => n.active)) throw new AppError('no_fulfillment_mode');
    }
    // D10
    if (!Object.values(input.payments).some(Boolean)) throw new AppError('no_payment_method');
    // D11: a chave gravada é a normalizada. Sem o Pix ligado, a chave pode faltar, mas, se veio, tem de valer.
    let pixKey: string | null = null;
    if (input.pix) {
      pixKey = normalizePixKey(input.pix.keyType, input.pix.key);
      if (pixKey === null) throw new AppError('pix_key_invalid');
    } else if (input.payments.pix) {
      throw new AppError('pix_key_invalid');
    }

    const values = toSettingsValues(input, pixKey);
    const saved =
      version === 0
        ? await repo.insertSettings(tx, unitId, values)
        : await repo.updateSettings(tx, unitId, version, values);
    if (!saved) throw new AppError('version_conflict');
    return toUnitSettings(saved);
  });
}

// ── Bairros ────────────────────────────────────────────────────────

/** Onde fica a unidade. Lido numa transação própria: a malha global usa outra conexão do pool. */
async function unitCity(ctx: ServiceContext, unitId: string) {
  return withTenant(ctx, async (tx) => {
    await assertUnit(ctx, tx, unitId);
    const unit = await unitsRepo.findById(tx, unitId);
    return {
      code: unit?.cityIbgeCode ?? null,
      name: unit?.city ?? null,
      state: unit?.state ?? null,
    };
  });
}

/** Os bairros oficiais da cidade da unidade: pelo código IBGE e, sem ele, pelo nome e UF. */
async function officialOfUnit(ctx: ServiceContext, unitId: string): Promise<GeoNeighborhood[]> {
  const city = await unitCity(ctx, unitId);
  if (city.code) return geoNeighborhoodsRepo.listByCityCode(city.code);
  if (city.name && city.state) return geoNeighborhoodsRepo.listByCityName(city.state, city.name);
  return [];
}

/** O bairro oficial tem que existir e ser da cidade da unidade (400 se não). */
async function officialFor(
  ctx: ServiceContext,
  unitId: string,
  code: string,
): Promise<GeoNeighborhood> {
  const found = (await officialOfUnit(ctx, unitId)).find((row) => row.code === code);
  if (!found) throw new AppError('validation_failed', [{ path: 'ibgeCode', issue: 'unknown' }]);
  return found;
}

export async function listOfficialNeighborhoods(
  ctx: ServiceContext,
  unitId: string,
): Promise<OfficialNeighborhoodList> {
  if (!inUnitScope(ctx, unitId)) throw new AppError('not_found');
  const rows = await officialOfUnit(ctx, unitId);
  return { items: rows.map(({ code, name, area }) => ({ code, name, area })) };
}

export async function createNeighborhood(
  ctx: ServiceContext,
  unitId: string,
  input: CreateNeighborhoodInput,
): Promise<Neighborhood> {
  if (!inUnitScope(ctx, unitId)) throw new AppError('not_found');
  const { ibgeCode, ...own } = input;
  const official = ibgeCode === undefined ? undefined : await officialFor(ctx, unitId, ibgeCode);
  return withTenant(ctx, async (tx) => {
    await lockUnitOperation(tx, unitId);
    await assertUnit(ctx, tx, unitId);
    const rows = await repo.listNeighborhoods(tx, unitId);
    assertNameFree(rows, input.name);
    if (rows.length >= NEIGHBORHOOD_LIMIT) throw new AppError('catalog_limit_reached');
    const sort = rows.reduce((max, row) => Math.max(max, row.sort), -1) + 1;
    const outline = official && {
      area: official.area,
      areaSource: 'ibge' as const,
      ibgeCode: official.code,
    };
    return toNeighborhood(
      await repo.insertNeighborhood(tx, { id: newId(), unitId, sort, ...own, ...outline }),
    );
  });
}

export async function updateNeighborhood(
  ctx: ServiceContext,
  unitId: string,
  neighborhoodId: string,
  { version, ...changes }: UpdateNeighborhoodInput,
): Promise<Neighborhood> {
  if (!inUnitScope(ctx, unitId)) throw new AppError('not_found');
  const { area, ibgeCode, ...rest } = changes;
  const official = ibgeCode === undefined ? undefined : await officialFor(ctx, unitId, ibgeCode);
  return withTenant(ctx, async (tx) => {
    await lockUnitOperation(tx, unitId);
    await assertUnit(ctx, tx, unitId);
    const current = await repo.findNeighborhood(tx, unitId, neighborhoodId);
    if (!current) throw new AppError('not_found');
    if (current.version !== version) throw new AppError('version_conflict');

    const rows = await repo.listNeighborhoods(tx, unitId);
    if (changes.name !== undefined) assertNameFree(rows, changes.name, neighborhoodId);
    if (changes.active === false && current.active) {
      const settings = await repo.findSettings(tx, unitId);
      const otherActive = rows.some((row) => row.id !== neighborhoodId && row.active);
      if (settings?.deliveryMode === 'neighborhoods' && !otherActive) {
        throw new AppError('no_fulfillment_mode');
      }
    }

    // O contorno do desenho apaga o código; o do IBGE vem do servidor, nunca do cliente.
    let areaChanges: repo.NeighborhoodChanges = {};
    if (official) {
      areaChanges = { area: official.area, areaSource: 'ibge', ibgeCode: official.code };
    } else if (area !== undefined) {
      areaChanges = { area, areaSource: area === null ? null : 'drawn', ibgeCode: null };
    }
    const updated = await repo.updateNeighborhood(tx, unitId, neighborhoodId, version, {
      ...rest,
      ...areaChanges,
    });
    if (!updated) throw new AppError('version_conflict');
    return toNeighborhood(updated);
  });
}

/** D10 da 004: o conjunto enviado tem de ser exatamente o gravado. Não sobe o version. */
export function reorderNeighborhoods(
  ctx: ServiceContext,
  unitId: string,
  ids: string[],
): Promise<Neighborhood[]> {
  if (!inUnitScope(ctx, unitId)) return Promise.reject(new AppError('not_found'));
  return withTenant(ctx, async (tx) => {
    await lockUnitOperation(tx, unitId);
    await assertUnit(ctx, tx, unitId);
    const stored = (await repo.listNeighborhoods(tx, unitId)).map((row) => row.id);
    const known = new Set(stored);
    if (ids.length !== stored.length || !ids.every((id) => known.has(id))) {
      throw new AppError('order_mismatch');
    }
    await repo.writeNeighborhoodOrder(tx, unitId, ids);
    return (await repo.listNeighborhoods(tx, unitId)).map(toNeighborhood);
  });
}

// ── Prévia do Pix ──────────────────────────────────────────────────

/** Usa a chave gravada, sem txid. */
export function pixPreview(
  ctx: ServiceContext,
  unitId: string,
  amountCents: number,
): Promise<PixPreviewResult> {
  if (!inUnitScope(ctx, unitId)) return Promise.reject(new AppError('not_found'));
  return withTenant(ctx, async (tx) => {
    await assertUnit(ctx, tx, unitId);
    const { pix } = toUnitSettings(await repo.findSettings(tx, unitId));
    if (!pix) throw new AppError('pix_not_configured');
    return {
      payload: pixPayload({
        key: pix.key,
        merchantName: pix.merchantName,
        merchantCity: pix.merchantCity,
        amountCents,
      }),
    };
  });
}
