// Casos de uso do catálogo: a leitura pública e o cálculo (spec 001, 6.1) e o admin (6.2).
// Nada de HTTP neste arquivo.
import type {
  CreatePizzaSizeInput,
  CreatePriceTierInput,
  ErrorDetail,
  PizzaItemInput,
  PizzaQuote,
  PizzaSettings,
  PizzaSize,
  PriceTier,
  PublicPizzaCatalog,
  PutPizzaSettingsInput,
  StaffPizzaCatalog,
  UpdatePizzaSizeInput,
  UpdatePriceTierInput,
} from '@foodflow/contracts';
import { quotePizza } from '@foodflow/pizza-pricing';
import { withTenant, type TenantTx } from '../../platform/db/with-tenant.js';
import { AppError } from '../../platform/http/errors.js';
import { resolvePublicTenant } from '../../platform/http/public-tenant.js';
import type { ServiceContext } from '../../platform/http/service-context.js';
import { newId } from '../../platform/ids.js';
import {
  toPizzaSettings,
  toPizzaSize,
  toPriceTier,
  toPublicCatalog,
  toStaffCatalog,
} from './pizza-catalog.mapper.js';
import {
  assertCoversActiveSizes,
  lockCatalogPrices,
  missingPricesForSize,
} from './pizza-catalog.prices.js';
import * as repo from './pizza-catalog.repository.js';

/** O quotePizza devolve um objeto; a API responde no formato da seção 9 da spec 000. */
const toErrorDetails = (details?: Record<string, unknown>): ErrorDetail[] | undefined =>
  details && Object.entries(details).map(([path, value]) => ({ path, issue: String(value) }));

export async function getPublicCatalog(host: string): Promise<PublicPizzaCatalog> {
  const { tenantId } = await resolvePublicTenant(host);
  const rows = await withTenant({ tenantId, accountId: null }, repo.loadActiveCatalog);
  return toPublicCatalog(rows);
}

/** Não grava nada (decisão 60). O cálculo roda fora da transação, com o catálogo já lido. */
export async function quote(host: string, input: PizzaItemInput): Promise<PizzaQuote> {
  const result = quotePizza(await getPublicCatalog(host), input);
  if (!result.ok) throw new AppError(result.error, toErrorDetails(result.details));
  return result.quote;
}

// ── Admin ──────────────────────────────────────────────────────────

export function getStaffCatalog(ctx: ServiceContext): Promise<StaffPizzaCatalog> {
  return withTenant(ctx, async (tx) => toStaffCatalog(await repo.loadFullCatalog(tx)));
}

export function getSettings(ctx: ServiceContext): Promise<PizzaSettings> {
  return withTenant(ctx, async (tx) => toPizzaSettings(await repo.findSettings(tx)));
}

/** version 0 cria a linha; senão, precisa bater. Não há 404: a configuração sempre existe. */
export function putSettings(
  ctx: ServiceContext,
  { version, ...values }: PutPizzaSettingsInput,
): Promise<PizzaSettings> {
  return withTenant(ctx, async (tx) => {
    const saved =
      version === 0
        ? await repo.insertSettings(tx, values)
        : await repo.updateSettings(tx, version, values);
    if (!saved) throw new AppError('version_conflict');
    return toPizzaSettings(saved);
  });
}

// ── Tamanhos e faixas ──────────────────────────────────────────────

/** Por tipo, contando os inativos (6.2). Sem trava: duas criações juntas podem passar. */
const CATALOG_LIMIT = 200;

async function assertBelowLimit(tx: TenantTx, count: (tx: TenantTx) => Promise<number>) {
  if ((await count(tx)) >= CATALOG_LIMIT) throw new AppError('catalog_limit_reached');
}

/** Nenhuma linha mudou: ou a versão é antiga, ou o registro não existe neste tenant. */
const staleOrMissing = (exists: unknown) => new AppError(exists ? 'version_conflict' : 'not_found');

export function createSize(ctx: ServiceContext, input: CreatePizzaSizeInput): Promise<PizzaSize> {
  return withTenant(ctx, async (tx) => {
    await assertBelowLimit(tx, repo.countSizes);
    // Nasce inativo, então não precisa de preço nem da trava.
    return toPizzaSize(await repo.insertSize(tx, { id: newId(), ...input, active: false }));
  });
}

export function updateSize(
  ctx: ServiceContext,
  sizeId: string,
  { version, ...changes }: UpdatePizzaSizeInput,
): Promise<PizzaSize> {
  return withTenant(ctx, async (tx) => {
    if (changes.active === true) {
      await lockCatalogPrices(tx);
      const current = await repo.findSize(tx, sizeId);
      if (current?.version !== version) throw staleOrMissing(current);
      // Só quem está sendo ativado precisa ter todos os preços.
      if (!current.active) {
        const missing = await missingPricesForSize(tx, sizeId);
        if (missing.length > 0) throw new AppError('prices_incomplete', missing);
      }
    }
    const updated = await repo.updateSize(tx, sizeId, version, changes);
    if (!updated) throw staleOrMissing(await repo.findSize(tx, sizeId));
    return toPizzaSize(updated);
  });
}

export function createTier(
  ctx: ServiceContext,
  { prices, ...input }: CreatePriceTierInput,
): Promise<PriceTier> {
  return withTenant(ctx, async (tx) => {
    await lockCatalogPrices(tx);
    await assertBelowLimit(tx, repo.countTiers);
    await assertCoversActiveSizes(tx, prices);
    const { id } = await repo.insertTier(tx, { id: newId(), ...input });
    await repo.replaceTierPrices(tx, id, prices);
    return readTier(tx, id);
  });
}

export function updateTier(
  ctx: ServiceContext,
  tierId: string,
  { version, prices, ...changes }: UpdatePriceTierInput,
): Promise<PriceTier> {
  return withTenant(ctx, async (tx) => {
    if (prices) await lockCatalogPrices(tx);
    // O update vem antes: um erro nos preços desfaz a transação inteira.
    const updated = await repo.updateTier(tx, tierId, version, changes);
    if (!updated) throw staleOrMissing(await repo.findTier(tx, tierId));
    if (prices) {
      await assertCoversActiveSizes(tx, prices);
      await repo.replaceTierPrices(tx, tierId, prices);
    }
    return readTier(tx, tierId);
  });
}

/** Relê a faixa para os preços saírem na ordem dos tamanhos. */
async function readTier(tx: TenantTx, tierId: string): Promise<PriceTier> {
  const found = await repo.findTier(tx, tierId);
  if (!found) throw new AppError('not_found');
  return toPriceTier(found.tier, found.prices);
}
