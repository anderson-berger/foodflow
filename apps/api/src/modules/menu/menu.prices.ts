// Preços completos (spec 013, 4.1 e C3): todo tamanho ativo tem preço em toda faixa, produto e opção da grade.
import type { ErrorDetail } from '@foodflow/contracts';
import type { TenantTx } from '../../platform/db/with-tenant.js';
import { AppError } from '../../platform/http/errors.js';
import {
  listItemIdsWithoutPrice,
  listProductIdsWithoutPrice,
  listSizes,
  listTierIdsWithoutPrice,
} from './menu.repository.js';

interface SizePrice {
  sizeId: string;
  priceCents: number;
}

/** Lança size_not_found ou prices_incomplete. Preço de tamanho inativo é aceito. */
export async function assertCoversActiveSizes(
  tx: TenantTx,
  gridId: string,
  prices: readonly SizePrice[],
): Promise<void> {
  const sizes = await listSizes(tx, gridId);
  const known = new Set(sizes.map((size) => size.id));
  const unknown = prices.find((price) => !known.has(price.sizeId));
  if (unknown) {
    throw new AppError('size_not_found', [{ path: 'sizeId', issue: unknown.sizeId }]);
  }

  const priced = new Set(prices.map((price) => price.sizeId));
  const missing = sizes.filter((size) => size.active && !priced.has(size.id));
  if (missing.length > 0) {
    throw new AppError(
      'prices_incomplete',
      missing.map((size) => ({ path: 'sizeId', issue: size.id })),
    );
  }
}

/** Para ativar um tamanho: faixas, produtos e opções da grade sem preço nele. */
export async function missingPricesForSize(
  tx: TenantTx,
  gridId: string,
  sizeId: string,
): Promise<ErrorDetail[]> {
  const tiers = await listTierIdsWithoutPrice(tx, gridId, sizeId);
  const products = await listProductIdsWithoutPrice(tx, gridId, sizeId);
  const items = await listItemIdsWithoutPrice(tx, gridId, sizeId);
  return [
    ...tiers.map((issue) => ({ path: 'tierId', issue })),
    ...products.map((issue) => ({ path: 'productId', issue })),
    ...items.map((issue) => ({ path: 'itemId', issue })),
  ];
}
