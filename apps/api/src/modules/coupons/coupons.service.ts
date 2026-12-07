// Casos de uso do cadastro de cupons (spec 008, seções 4 e 7). Nada de HTTP aqui.
import type {
  ArchiveCouponInput,
  CreateCouponInput,
  StaffCoupon,
  StaffCouponList,
  UpdateCouponInput,
} from '@foodflow/contracts';
import { tenantTimeZone } from '../../platform/db/global-repos/tenant-time-zone.js';
import { withTenant, type TenantTx } from '../../platform/db/with-tenant.js';
import { AppError } from '../../platform/http/errors.js';
import type { ServiceContext } from '../../platform/http/service-context.js';
import { newId } from '../../platform/ids.js';
import { toFields, toStaffCoupon, type CouponFields } from './coupons.mapper.js';
import * as repo from './coupons.repository.js';
import { localDate } from './coupons.situation.js';

/** O código repetido vira 409; dois "divulgar" ao mesmo tempo, conflito de versão. */
async function translateUnique<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    const pg = error as { code?: string; constraint?: string } | null;
    if (pg?.code === '23505') {
      if (pg.constraint === 'coupons_code_key') throw new AppError('coupon_code_taken');
      if (pg.constraint === 'coupons_featured_key') throw new AppError('version_conflict');
    }
    throw error;
  }
}

/** A data de hoje no fuso do restaurante. Lê tabela global: antes do withTenant. */
const todayOf = async (ctx: ServiceContext): Promise<string> =>
  localDate(ctx.clock.now(), await tenantTimeZone(ctx.tenantId));

/** Busca com trava; arquivado ou de outro tenant é 404, versão velha é 409. */
async function lockedCoupon(tx: TenantTx, id: string, version: number) {
  const row = await repo.findForUpdate(tx, id);
  if (!row) throw new AppError('not_found');
  if (row.version !== version) throw new AppError('version_conflict');
  return row;
}

/** Campo ausente fica como está; null é um valor (data ou limite removido). */
function mergeChanges(current: CouponFields, changes: Omit<UpdateCouponInput, 'version'>) {
  const merged = { ...current };
  for (const key of Object.keys(current) as (keyof CouponFields)[]) {
    const value = changes[key];
    if (value !== undefined) Object.assign(merged, { [key]: value });
  }
  return merged;
}

export async function listCoupons(ctx: ServiceContext): Promise<StaffCouponList> {
  const today = await todayOf(ctx);
  return withTenant(ctx, async (tx) => {
    const rows = await repo.listActive(tx);
    const uses = await repo.countUses(
      tx,
      rows.map((r) => r.id),
    );
    return { coupons: rows.map((r) => toStaffCoupon(r, uses.get(r.id) ?? 0, today)) };
  });
}

export async function createCoupon(
  ctx: ServiceContext,
  input: CreateCouponInput,
): Promise<StaffCoupon> {
  const today = await todayOf(ctx);
  return translateUnique(() =>
    withTenant(ctx, async (tx) => {
      if (input.featured) await repo.clearFeatured(tx);
      const row = await repo.insertCoupon(tx, newId(), input);
      return toStaffCoupon(row, 0, today);
    }),
  );
}

export async function updateCoupon(
  ctx: ServiceContext,
  id: string,
  { version, ...changes }: UpdateCouponInput,
): Promise<StaffCoupon> {
  const today = await todayOf(ctx);
  return translateUnique(() =>
    withTenant(ctx, async (tx) => {
      const row = await lockedCoupon(tx, id, version);
      const merged = mergeChanges(toFields(row), changes);
      if (merged.startsOn !== null && merged.endsOn !== null && merged.startsOn > merged.endsOn) {
        throw new AppError('validation_failed', [{ path: 'endsOn', issue: 'dates_order' }]);
      }
      if (merged.featured && !row.featured) await repo.clearFeatured(tx, id);
      const saved = await repo.updateCoupon(tx, id, version, merged);
      const uses = await repo.countUses(tx, [id]);
      return toStaffCoupon(saved, uses.get(id) ?? 0, today);
    }),
  );
}

export function archiveCoupon(
  ctx: ServiceContext,
  id: string,
  { version }: ArchiveCouponInput,
): Promise<void> {
  return withTenant(ctx, async (tx) => {
    await lockedCoupon(tx, id, version);
    await repo.archiveCoupon(tx, id, version);
  });
}
