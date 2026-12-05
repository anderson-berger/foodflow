// Casos de uso do catálogo de produtos: a leitura pública e o cálculo (spec 004, 9.1).
// Nada de HTTP neste arquivo.
import type {
  CreateProductCategoryInput,
  CreateProductInput,
  CreateProductOptionGroupInput,
  CreateProductOptionItemInput,
  CreateProductVariantInput,
  ErrorDetail,
  Product,
  ProductCategory,
  ProductItemInput,
  ProductOptionGroup,
  ProductOptionItem,
  ProductQuote,
  ProductVariant,
  PublicProductCatalog,
  StaffProductCatalog,
  UpdateProductCategoryInput,
  UpdateProductInput,
  UpdateProductOptionGroupInput,
  UpdateProductOptionItemInput,
  UpdateProductVariantInput,
} from '@foodflow/contracts';
import { quoteProduct as quoteProductPure } from '@foodflow/product-pricing';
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
import { assertStaysSatisfiable } from './product-catalog.groups.js';
import {
  toProductCategory,
  toProductOptionGroup,
  toProductOptionItem,
  toProducts,
  toProductVariant,
  toPublicProductCatalog,
  toStaffProductCatalog,
} from './product-catalog.mapper.js';
import { lockProductCatalog } from './product-catalog.lock.js';
import * as repo from './product-catalog.repository.js';

/** O quoteProduct devolve um objeto; a API responde no formato da seção 9 da spec 000. */
const toErrorDetails = (details?: Record<string, unknown>): ErrorDetail[] | undefined =>
  details && Object.entries(details).map(([path, value]) => ({ path, issue: String(value) }));

/** O catálogo público lido no tx de quem chama (o pedido, spec 006, P2). */
export async function loadPublicProductCatalog(tx: TenantTx): Promise<PublicProductCatalog> {
  return toPublicProductCatalog(await repo.loadVisibleCatalog(tx));
}

export async function getPublicProductCatalog(host: string): Promise<PublicProductCatalog> {
  const { tenantId } = await resolvePublicTenant(host);
  return withTenant({ tenantId, accountId: null }, loadPublicProductCatalog);
}

/** Não grava nada (decisão 60). O cálculo roda fora da transação, com o catálogo já lido. */
export async function quoteProduct(host: string, input: ProductItemInput): Promise<ProductQuote> {
  const result = quoteProductPure(await getPublicProductCatalog(host), input);
  if (!result.ok) throw new AppError(result.error, toErrorDetails(result.details));
  return result.quote;
}

// ── Admin (T04) ────────────────────────────────────────────────────

export function getStaffProductCatalog(ctx: ServiceContext): Promise<StaffProductCatalog> {
  return withTenant(ctx, async (tx) =>
    toStaffProductCatalog(await repo.loadFullProductCatalog(tx)),
  );
}

/** Por tipo, contando os inativos (D11). A trava, pega antes, impede duas criações juntas. */
const CATALOG_LIMIT = 200;

/** As variações de um produto, contando as inativas (D2). */
const VARIANT_LIMIT = 10;

async function assertBelowLimit(tx: TenantTx, count: (tx: TenantTx) => Promise<number>) {
  if ((await count(tx)) >= CATALOG_LIMIT) throw new AppError('catalog_limit_reached');
}

/** Nenhuma linha mudou: ou a versão é antiga, ou o registro não existe neste tenant. */
const staleOrMissing = (exists: unknown) => new AppError(exists ? 'version_conflict' : 'not_found');

/** Um produto pronto para a resposta, com as variações e as ligações. */
async function productOf(tx: TenantTx, id: string): Promise<Product> {
  const [product] = toProducts(await repo.loadProducts(tx, [id]));
  if (!product) throw new AppError('not_found');
  return product;
}

async function variantOf(tx: TenantTx, id: string): Promise<ProductVariant> {
  const variant = await repo.findVariantRow(tx, id);
  if (!variant) throw new AppError('not_found');
  return toProductVariant(variant);
}

export function createCategory(
  ctx: ServiceContext,
  input: CreateProductCategoryInput,
): Promise<ProductCategory> {
  return withTenant(ctx, async (tx) => {
    await lockProductCatalog(tx);
    await assertBelowLimit(tx, repo.countCategories);
    const sort = await repo.nextCategorySort(tx);
    return toProductCategory(await repo.insertCategory(tx, { id: newId(), ...input, sort }));
  });
}

export function updateCategory(
  ctx: ServiceContext,
  categoryId: string,
  { version, ...changes }: UpdateProductCategoryInput,
): Promise<ProductCategory> {
  return withTenant(ctx, async (tx) => {
    const updated = await repo.updateCategory(tx, categoryId, version, changes);
    if (!updated) throw staleOrMissing(await repo.findCategory(tx, categoryId));
    return toProductCategory(updated);
  });
}

export function createProduct(
  ctx: ServiceContext,
  { variants, ...input }: CreateProductInput,
): Promise<Product> {
  return withTenant(ctx, async (tx) => {
    await lockProductCatalog(tx);
    await assertBelowLimit(tx, repo.countProducts);
    if (!(await repo.findCategory(tx, input.categoryId))) {
      throw new AppError('category_not_found');
    }
    const id = newId();
    const sort = await repo.nextProductSort(tx, input.categoryId);
    await repo.insertProduct(tx, { id, ...input, sort });
    await repo.insertVariants(
      tx,
      variants.map((variant, position) => ({
        id: newId(),
        productId: id,
        ...variant,
        sort: position,
      })),
    );
    return productOf(tx, id);
  });
}

export function updateProduct(
  ctx: ServiceContext,
  productId: string,
  { version, ...changes }: UpdateProductInput,
): Promise<Product> {
  return withTenant(ctx, async (tx) => {
    const set: repo.ProductChanges = { ...changes };
    // Ativar e desativar entram na D2; trocar de categoria muda a ordem das duas listas.
    if (changes.active !== undefined || changes.categoryId !== undefined) {
      await lockProductCatalog(tx);
      const current = await repo.findProduct(tx, productId);
      if (current?.version !== version) throw staleOrMissing(current);
      if (changes.active === true && !current.active) {
        if ((await repo.countActiveVariants(tx, productId)) === 0) {
          throw new AppError('product_without_variant');
        }
      }
      if (changes.categoryId !== undefined && changes.categoryId !== current.categoryId) {
        if (!(await repo.findCategory(tx, changes.categoryId))) {
          throw new AppError('category_not_found');
        }
        set.sort = await repo.nextProductSort(tx, changes.categoryId);
      }
    }
    if (!(await repo.updateProduct(tx, productId, version, set))) {
      throw staleOrMissing(await repo.findProduct(tx, productId));
    }
    return productOf(tx, productId);
  });
}

/**
 * I7, I8: confere o produto antes de tocar no storage; copia fora da transação; depois grava a
 * chave e o image.discarded da antiga. A última vence. Sem trava do catálogo: a foto não mexe
 * em limite, ativo nem ordem.
 */
export async function putProductPhoto(
  ctx: ServiceContext,
  storage: ImageStorage,
  productId: string,
  key: string,
): Promise<Product> {
  await withTenant(ctx, async (tx) => {
    if (!(await repo.findProduct(tx, productId))) throw new AppError('not_found');
  });
  const finalKey = await confirmUpload(storage, { tenantId: ctx.tenantId, key, kind: 'photo' });
  return withTenant(ctx, async (tx) => {
    const current = await repo.findProductForUpdate(tx, productId);
    if (!current) throw new AppError('not_found');
    await repo.setProductPhotoKey(tx, productId, finalKey);
    if (current.photoKey !== null) await discardPhoto(tx, ctx, productId, current.photoKey);
    return productOf(tx, productId);
  });
}

/** Idempotente: sem foto, nada muda e não há evento. */
export function removeProductPhoto(ctx: ServiceContext, productId: string): Promise<Product> {
  return withTenant(ctx, async (tx) => {
    const current = await repo.findProductForUpdate(tx, productId);
    if (!current) throw new AppError('not_found');
    if (current.photoKey !== null) {
      await repo.setProductPhotoKey(tx, productId, null);
      await discardPhoto(tx, ctx, productId, current.photoKey);
    }
    return productOf(tx, productId);
  });
}

const discardPhoto = (tx: TenantTx, ctx: ServiceContext, productId: string, key: string) =>
  appendImageDiscarded(tx, { aggregateType: 'product', aggregateId: productId, key }, ctx.clock);

export function createVariant(
  ctx: ServiceContext,
  productId: string,
  input: CreateProductVariantInput,
): Promise<ProductVariant> {
  return withTenant(ctx, async (tx) => {
    await lockProductCatalog(tx);
    if (!(await repo.findProduct(tx, productId))) throw new AppError('not_found');
    if ((await repo.countVariants(tx, productId)) >= VARIANT_LIMIT) {
      throw new AppError('catalog_limit_reached');
    }
    const id = newId();
    const sort = await repo.nextVariantSort(tx, productId);
    await repo.insertVariants(tx, [{ id, productId, ...input, sort }]);
    return variantOf(tx, id);
  });
}

export function updateVariant(
  ctx: ServiceContext,
  variantId: string,
  { version, ...changes }: UpdateProductVariantInput,
): Promise<ProductVariant> {
  return withTenant(ctx, async (tx) => {
    if (changes.active === false) {
      await lockProductCatalog(tx);
      const current = await repo.findVariant(tx, variantId);
      if (current?.version !== version) throw staleOrMissing(current);
      // D2: a última variação ativa de um produto ativo não sai.
      if (current.active) {
        const product = await repo.findProduct(tx, current.productId);
        if (product?.active && (await repo.countActiveVariants(tx, product.id, variantId)) === 0) {
          throw new AppError('product_without_variant');
        }
      }
    }
    if (!(await repo.updateVariant(tx, variantId, version, changes))) {
      throw staleOrMissing(await repo.findVariant(tx, variantId));
    }
    return variantOf(tx, variantId);
  });
}

// ── Ordem (D10) ────────────────────────────────────────────────────

/** O conjunto enviado tem de ser exatamente o gravado: falta, sobra ou id de outro tenant. */
function assertSameIds(sent: string[], stored: string[]): void {
  const known = new Set(stored);
  if (sent.length !== stored.length || !sent.every((id) => known.has(id))) {
    throw new AppError('order_mismatch');
  }
}

export function reorderCategories(ctx: ServiceContext, ids: string[]): Promise<ProductCategory[]> {
  return withTenant(ctx, async (tx) => {
    await lockProductCatalog(tx);
    assertSameIds(ids, await repo.listCategoryIds(tx));
    await repo.writeOrder(tx, 'productCategories', ids);
    return (await repo.listCategories(tx)).map(toProductCategory);
  });
}

export function reorderProducts(
  ctx: ServiceContext,
  categoryId: string,
  ids: string[],
): Promise<Product[]> {
  return withTenant(ctx, async (tx) => {
    await lockProductCatalog(tx);
    if (!(await repo.findCategory(tx, categoryId))) throw new AppError('not_found');
    assertSameIds(ids, await repo.listProductIds(tx, categoryId));
    await repo.writeOrder(tx, 'products', ids);
    return toProducts(await repo.loadProducts(tx, ids));
  });
}

export function reorderVariants(
  ctx: ServiceContext,
  productId: string,
  ids: string[],
): Promise<ProductVariant[]> {
  return withTenant(ctx, async (tx) => {
    await lockProductCatalog(tx);
    if (!(await repo.findProduct(tx, productId))) throw new AppError('not_found');
    assertSameIds(ids, await repo.listVariantIds(tx, productId));
    await repo.writeOrder(tx, 'productVariants', ids);
    return (await repo.listVariants(tx, ids)).map(toProductVariant);
  });
}

// ── Grupos, opções e ligação (T05) ─────────────────────────────────

export function createGroup(
  ctx: ServiceContext,
  input: CreateProductOptionGroupInput,
): Promise<ProductOptionGroup> {
  return withTenant(ctx, async (tx) => {
    await lockProductCatalog(tx);
    await assertBelowLimit(tx, repo.countGroups);
    const sort = await repo.nextGroupSort(tx);
    const row = await repo.insertGroup(tx, { id: newId(), ...input, sort, active: true });
    return toProductOptionGroup(row, []);
  });
}

export function updateGroup(
  ctx: ServiceContext,
  groupId: string,
  { version, ...changes }: UpdateProductOptionGroupInput,
): Promise<ProductOptionGroup> {
  return withTenant(ctx, async (tx) => {
    // Só o mínimo e o ativo mudam o que a loja consegue atender (D5).
    if (changes.minSelect !== undefined || changes.active !== undefined) {
      await lockProductCatalog(tx);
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
    return toProductOptionGroup(updated, await repo.listGroupItems(tx, groupId));
  });
}

/** Antes de gravar: o grupo continua atendível com `delta` opções ativas a mais? */
async function assertGroupAcceptsItems(tx: TenantTx, group: repo.OptionGroupRow, delta: 1 | -1) {
  const activeItems = await repo.countActiveItems(tx, group.id);
  const { active, minSelect } = group;
  assertStaysSatisfiable(
    { active, minSelect, activeItems },
    { active, minSelect, activeItems: activeItems + delta },
  );
}

async function itemOf(tx: TenantTx, id: string): Promise<ProductOptionItem> {
  const row = await repo.findItemRow(tx, id);
  if (!row) throw new AppError('not_found');
  return toProductOptionItem(row);
}

export function createItem(
  ctx: ServiceContext,
  groupId: string,
  input: CreateProductOptionItemInput,
): Promise<ProductOptionItem> {
  return withTenant(ctx, async (tx) => {
    await lockProductCatalog(tx);
    const group = await repo.findGroup(tx, groupId);
    if (!group) throw new AppError('not_found');
    await assertBelowLimit(tx, repo.countItems);
    await assertGroupAcceptsItems(tx, group, 1);
    const id = newId();
    const sort = await repo.nextItemSort(tx, groupId);
    await repo.insertItem(tx, { id, groupId, ...input, sort, active: true });
    return itemOf(tx, id);
  });
}

export function updateItem(
  ctx: ServiceContext,
  itemId: string,
  { version, ...changes }: UpdateProductOptionItemInput,
): Promise<ProductOptionItem> {
  return withTenant(ctx, async (tx) => {
    if (changes.active !== undefined) {
      await lockProductCatalog(tx);
      const current = await repo.findItem(tx, itemId);
      if (current?.version !== version) throw staleOrMissing(current);
      if (changes.active !== current.active) {
        const group = await repo.findGroup(tx, current.groupId);
        if (group) await assertGroupAcceptsItems(tx, group, changes.active ? 1 : -1);
      }
    }
    if (!(await repo.updateItem(tx, itemId, version, changes))) {
      throw staleOrMissing(await repo.findItem(tx, itemId));
    }
    return itemOf(tx, itemId);
  });
}

export function reorderGroups(ctx: ServiceContext, ids: string[]): Promise<ProductOptionGroup[]> {
  return withTenant(ctx, async (tx) => {
    await lockProductCatalog(tx);
    assertSameIds(ids, await repo.listGroupIds(tx));
    await repo.writeOrder(tx, 'productOptionGroups', ids);
    const [groups, items] = [await repo.listGroups(tx), await repo.listAllItems(tx)];
    return groups.map((group) =>
      toProductOptionGroup(
        group,
        items.filter((item) => item.groupId === group.id),
      ),
    );
  });
}

export function reorderItems(
  ctx: ServiceContext,
  groupId: string,
  ids: string[],
): Promise<ProductOptionItem[]> {
  return withTenant(ctx, async (tx) => {
    await lockProductCatalog(tx);
    if (!(await repo.findGroup(tx, groupId))) throw new AppError('not_found');
    assertSameIds(ids, await repo.listItemIds(tx, groupId));
    await repo.writeOrder(tx, 'productOptionItems', ids);
    return (await repo.listGroupItems(tx, groupId)).map(toProductOptionItem);
  });
}

/** Troca a ligação inteira do produto. Não sobe o version dele. */
export function setProductGroups(
  ctx: ServiceContext,
  productId: string,
  groupIds: string[],
): Promise<Product> {
  return withTenant(ctx, async (tx) => {
    await lockProductCatalog(tx);
    if (!(await repo.findProduct(tx, productId))) throw new AppError('not_found');
    if ((await repo.findGroupIds(tx, groupIds)).length !== groupIds.length) {
      throw new AppError('option_group_not_found');
    }
    await repo.replaceProductLinks(tx, productId, groupIds);
    return productOf(tx, productId);
  });
}
