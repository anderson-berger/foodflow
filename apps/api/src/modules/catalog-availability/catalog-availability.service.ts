// Casos de uso do esgotado e das configurações do catálogo (spec 004, 9.3). Nada de HTTP aqui.
import {
  SoldOutMode,
  type AvailabilityResult,
  type CatalogSettings,
  type PutCatalogSettingsInput,
  type SetAvailabilityInput,
} from '@foodflow/contracts';
import { tenantTimeZone } from '../../platform/db/global-repos/tenant-time-zone.js';
import { withTenant } from '../../platform/db/with-tenant.js';
import { AppError } from '../../platform/http/errors.js';
import type { ServiceContext } from '../../platform/http/service-context.js';
import {
  setMenuOptionItemSoldOut,
  setMenuProductSoldOut,
  setMenuVariantSoldOut,
} from '../menu/index.js';
import { setFlavorSoldOut, setOptionItemSoldOut } from '../pizza-catalog/index.js';
import {
  setProductOptionItemSoldOut,
  setProductSoldOut,
  setVariantSoldOut,
} from '../product-catalog/index.js';
import * as repo from './catalog-availability.repository.js';
import { soldOutUntil } from './sold-out-until.js';

const TARGETS = {
  pizza_flavor: { write: setFlavorSoldOut, notFound: 'flavor_not_found' },
  pizza_option: { write: setOptionItemSoldOut, notFound: 'option_not_found' },
  product: { write: setProductSoldOut, notFound: 'product_not_found' },
  product_variant: { write: setVariantSoldOut, notFound: 'variant_not_found' },
  product_option: { write: setProductOptionItemSoldOut, notFound: 'option_not_found' },
  menu_product: { write: setMenuProductSoldOut, notFound: 'product_not_found' },
  menu_variant: { write: setMenuVariantSoldOut, notFound: 'variant_not_found' },
  menu_option: { write: setMenuOptionItemSoldOut, notFound: 'option_not_found' },
} as const;

/** Sem linha, vale o padrão next_day. */
const modeOf = (row: repo.CatalogSettingsRow | undefined): SoldOutMode =>
  row ? SoldOutMode.parse(row.soldOutMode) : 'next_day';

export async function setAvailability(
  ctx: ServiceContext,
  { target, id, soldOut }: SetAvailabilityInput,
): Promise<AvailabilityResult> {
  const timeZone = await tenantTimeZone(ctx.tenantId);
  return withTenant(ctx, async (tx) => {
    const now = await repo.dbNow(tx);
    const mode = modeOf(await repo.findCatalogSettings(tx));
    const until = soldOut ? soldOutUntil(now, mode, timeZone) : null;
    const { write, notFound } = TARGETS[target];
    if (!(await write(tx, id, soldOut, until))) throw new AppError(notFound);
    return { target, id, soldOut, until: until?.toISOString() ?? null };
  });
}

const toCatalogSettings = (row: repo.CatalogSettingsRow | undefined): CatalogSettings =>
  row
    ? {
        soldOutMode: modeOf(row),
        version: row.version,
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
      }
    : { soldOutMode: 'next_day', version: 0, createdAt: null, updatedAt: null };

export function getCatalogSettings(ctx: ServiceContext): Promise<CatalogSettings> {
  return withTenant(ctx, async (tx) => toCatalogSettings(await repo.findCatalogSettings(tx)));
}

/** version 0 cria a linha; senão, precisa bater. Não há 404: a configuração sempre existe. */
export function putCatalogSettings(
  ctx: ServiceContext,
  { version, soldOutMode }: PutCatalogSettingsInput,
): Promise<CatalogSettings> {
  return withTenant(ctx, async (tx) => {
    const saved =
      version === 0
        ? await repo.insertCatalogSettings(tx, soldOutMode)
        : await repo.updateCatalogSettings(tx, version, soldOutMode);
    if (!saved) throw new AppError('version_conflict');
    return toCatalogSettings(saved);
  });
}
