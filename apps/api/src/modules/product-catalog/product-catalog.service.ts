// Casos de uso do catálogo de produtos: a leitura pública e o cálculo (spec 004, 9.1).
// Nada de HTTP neste arquivo.
import type {
  CreateProductCategoryInput,
  CreateProductInput,
  CreateProductVariantInput,
  ErrorDetail,
  Product,
  ProductCategory,
  ProductItemInput,
  ProductQuote,
  ProductVariant,
  PublicProductCatalog,
  StaffProductCatalog,
  UpdateProductCategoryInput,
  UpdateProductInput,
  UpdateProductVariantInput,
} from '@foodflow/contracts';
import { quoteProduct as quoteProductPure } from '@foodflow/product-pricing';
import { withTenant, type TenantTx } from '../../platform/db/with-tenant.js';
import { AppError } from '../../platform/http/errors.js';
import { resolvePublicTenant } from '../../platform/http/public-tenant.js';
import type { ServiceContext } from '../../platform/http/service-context.js';
import { newId } from '../../platform/ids.js';
import {
  toProductCategory,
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

export async function getPublicProductCatalog(host: string): Promise<PublicProductCatalog> {
  const { tenantId } = await resolvePublicTenant(host);
  const rows = await withTenant({ tenantId, accountId: null }, repo.loadVisibleCatalog);
  return toPublicProductCatalog(rows);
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
