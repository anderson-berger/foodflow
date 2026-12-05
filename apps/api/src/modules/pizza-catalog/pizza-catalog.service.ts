// Casos de uso do catálogo: a leitura pública e o cálculo (spec 001, 6.1) e o admin (6.2).
// Nada de HTTP neste arquivo.
import type {
  CreateOptionGroupInput,
  CreateOptionItemInput,
  CreatePizzaFlavorInput,
  CreatePizzaSizeInput,
  CreatePriceTierInput,
  ErrorDetail,
  OptionGroup,
  OptionItem,
  PizzaFlavor,
  PizzaItemInput,
  PizzaQuote,
  PizzaSettings,
  PizzaSize,
  PriceTier,
  PublicPizzaCatalog,
  PutPizzaSettingsInput,
  StaffPizzaCatalog,
  UpdateOptionGroupInput,
  UpdateOptionItemInput,
  UpdatePizzaFlavorInput,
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
  appendImageDiscarded,
  confirmUpload,
  type ImageStorage,
} from '../../platform/images/index.js';
import {
  toOptionGroup,
  toOptionItem,
  toPizzaFlavor,
  toPizzaSettings,
  toPizzaSize,
  toPriceTier,
  toPublicCatalog,
  toStaffCatalog,
} from './pizza-catalog.mapper.js';
import { assertStaysSatisfiable } from './pizza-catalog.groups.js';
import { lockCatalog } from './pizza-catalog.lock.js';
import { assertCoversActiveSizes, missingPricesForSize } from './pizza-catalog.prices.js';
import * as repo from './pizza-catalog.repository.js';

/** O quotePizza devolve um objeto; a API responde no formato da seção 9 da spec 000. */
const toErrorDetails = (details?: Record<string, unknown>): ErrorDetail[] | undefined =>
  details && Object.entries(details).map(([path, value]) => ({ path, issue: String(value) }));

/** O catálogo público lido no tx de quem chama (o pedido, spec 006, P2). */
export async function loadPublicPizzaCatalog(tx: TenantTx): Promise<PublicPizzaCatalog> {
  return toPublicCatalog(await repo.loadActiveCatalog(tx));
}

export async function getPublicCatalog(host: string): Promise<PublicPizzaCatalog> {
  const { tenantId } = await resolvePublicTenant(host);
  return withTenant({ tenantId, accountId: null }, loadPublicPizzaCatalog);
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
      await lockCatalog(tx);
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
    await lockCatalog(tx);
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
    if (prices) await lockCatalog(tx);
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

// ── Sabores, grupos e opções ───────────────────────────────────────

/** A faixa vem no body: se não é do tenant, é 422, e não 404 (decisão 59). */
async function assertTierExists(tx: TenantTx, tierId: string) {
  if (!(await repo.findTier(tx, tierId))) {
    throw new AppError('tier_not_found', [{ path: 'tierId', issue: tierId }]);
  }
}

export function createFlavor(
  ctx: ServiceContext,
  input: CreatePizzaFlavorInput,
): Promise<PizzaFlavor> {
  return withTenant(ctx, async (tx) => {
    await assertBelowLimit(tx, repo.countFlavors);
    await assertTierExists(tx, input.tierId);
    const { id } = await repo.insertFlavor(tx, { id: newId(), ...input, active: true });
    return readFlavor(tx, id);
  });
}

export function updateFlavor(
  ctx: ServiceContext,
  flavorId: string,
  { version, ...changes }: UpdatePizzaFlavorInput,
): Promise<PizzaFlavor> {
  return withTenant(ctx, async (tx) => {
    // Antes da faixa: o recurso da URL que não existe é 404, qualquer que seja o body.
    const current = await repo.findFlavor(tx, flavorId);
    if (current?.version !== version) throw staleOrMissing(current);
    if (changes.tierId !== undefined) await assertTierExists(tx, changes.tierId);
    const updated = await repo.updateFlavor(tx, flavorId, version, changes);
    if (!updated) throw staleOrMissing(await repo.findFlavor(tx, flavorId));
    return readFlavor(tx, flavorId);
  });
}

/**
 * I7, I8: confere o sabor antes de tocar no storage; copia fora da transação; depois grava a
 * chave e o image.discarded da antiga. A última vence.
 */
export async function putFlavorPhoto(
  ctx: ServiceContext,
  storage: ImageStorage,
  flavorId: string,
  key: string,
): Promise<PizzaFlavor> {
  await withTenant(ctx, async (tx) => {
    if (!(await repo.findFlavor(tx, flavorId))) throw new AppError('not_found');
  });
  const finalKey = await confirmUpload(storage, { tenantId: ctx.tenantId, key, kind: 'photo' });
  return withTenant(ctx, async (tx) => {
    const current = await repo.findFlavorForUpdate(tx, flavorId);
    if (!current) throw new AppError('not_found');
    await repo.setFlavorPhotoKey(tx, flavorId, finalKey);
    if (current.photoKey !== null) await discardPhoto(tx, ctx, flavorId, current.photoKey);
    return readFlavor(tx, flavorId);
  });
}

/** Idempotente: sem foto, nada muda e não há evento. */
export function removeFlavorPhoto(ctx: ServiceContext, flavorId: string): Promise<PizzaFlavor> {
  return withTenant(ctx, async (tx) => {
    const current = await repo.findFlavorForUpdate(tx, flavorId);
    if (!current) throw new AppError('not_found');
    if (current.photoKey !== null) {
      await repo.setFlavorPhotoKey(tx, flavorId, null);
      await discardPhoto(tx, ctx, flavorId, current.photoKey);
    }
    return readFlavor(tx, flavorId);
  });
}

const discardPhoto = (tx: TenantTx, ctx: ServiceContext, flavorId: string, key: string) =>
  appendImageDiscarded(
    tx,
    { aggregateType: 'pizza_flavor', aggregateId: flavorId, key },
    ctx.clock,
  );

/** Relê o sabor com o esgotado efetivo (D7). */
async function readFlavor(tx: TenantTx, flavorId: string): Promise<PizzaFlavor> {
  const found = await repo.findFlavor(tx, flavorId);
  if (!found) throw new AppError('not_found');
  return toPizzaFlavor(found);
}

export function createGroup(
  ctx: ServiceContext,
  input: CreateOptionGroupInput,
): Promise<OptionGroup> {
  return withTenant(ctx, async (tx) => {
    await assertBelowLimit(tx, repo.countGroups);
    return toOptionGroup(await repo.insertGroup(tx, { id: newId(), ...input, active: true }));
  });
}

/** Sem checagem de preço: as opções ativas têm preço mesmo com o grupo inativo (6.3). */
export function updateGroup(
  ctx: ServiceContext,
  groupId: string,
  { version, ...changes }: UpdateOptionGroupInput,
): Promise<OptionGroup> {
  return withTenant(ctx, async (tx) => {
    // Só o mínimo e o ativo mudam o que a loja consegue atender.
    if (changes.minSelect !== undefined || changes.active !== undefined) {
      await lockCatalog(tx);
      const current = await repo.findGroup(tx, groupId);
      if (current?.version !== version) throw staleOrMissing(current);
      const activeItems = await repo.countActiveItems(tx, groupId);
      assertStaysSatisfiable(
        { active: current.active, minSelect: current.minSelect, activeItems },
        {
          active: changes.active ?? current.active,
          minSelect: changes.minSelect ?? current.minSelect,
          activeItems,
        },
      );
    }
    const updated = await repo.updateGroup(tx, groupId, version, changes);
    if (!updated) throw staleOrMissing(await repo.findGroup(tx, groupId));
    return toOptionGroup(updated);
  });
}

export function createItem(
  ctx: ServiceContext,
  groupId: string,
  { prices, ...input }: CreateOptionItemInput,
): Promise<OptionItem> {
  return withTenant(ctx, async (tx) => {
    await lockCatalog(tx);
    const group = await repo.findGroup(tx, groupId);
    if (!group) throw new AppError('not_found');
    await assertBelowLimit(tx, repo.countItems);
    await assertCoversActiveSizes(tx, prices);
    await assertGroupAcceptsItems(tx, group, 1);
    const { id } = await repo.insertItem(tx, { id: newId(), groupId, ...input, active: true });
    await repo.replaceItemPrices(tx, id, prices);
    return readItem(tx, id);
  });
}

export function updateItem(
  ctx: ServiceContext,
  itemId: string,
  { version, prices, ...changes }: UpdateOptionItemInput,
): Promise<OptionItem> {
  return withTenant(ctx, async (tx) => {
    if (prices || changes.active !== undefined) await lockCatalog(tx);
    const current = await repo.findItem(tx, itemId);
    if (current?.item.version !== version) throw staleOrMissing(current);
    const reactivating = changes.active === true && !current.item.active;
    // Confere os preços que valerão depois do PATCH: os do body, se vierem, senão os gravados.
    if (prices || reactivating) await assertCoversActiveSizes(tx, prices ?? current.prices);
    if (changes.active !== undefined && changes.active !== current.item.active) {
      const group = await repo.findGroup(tx, current.item.groupId);
      if (group) await assertGroupAcceptsItems(tx, group, changes.active ? 1 : -1);
    }
    const updated = await repo.updateItem(tx, itemId, version, changes);
    if (!updated) throw staleOrMissing(await repo.findItem(tx, itemId));
    if (prices) await repo.replaceItemPrices(tx, itemId, prices);
    return readItem(tx, itemId);
  });
}

/** Antes de gravar: o grupo continua atendível com `delta` opções ativas a mais? */
async function assertGroupAcceptsItems(tx: TenantTx, group: repo.GroupRow, delta: 1 | -1) {
  const activeItems = await repo.countActiveItems(tx, group.id);
  const { active, minSelect } = group;
  assertStaysSatisfiable(
    { active, minSelect, activeItems },
    { active, minSelect, activeItems: activeItems + delta },
  );
}

async function readItem(tx: TenantTx, itemId: string): Promise<OptionItem> {
  const found = await repo.findItem(tx, itemId);
  if (!found) throw new AppError('not_found');
  return toOptionItem(found.item, found.prices);
}
