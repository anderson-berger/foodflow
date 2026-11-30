// Preços completos (spec 001, 6.3): todo tamanho ativo tem preço em toda faixa e opção ativa.
import type { ErrorDetail, PriceTier } from '@foodflow/contracts';
import type { TenantTx } from '../../platform/db/with-tenant.js';
import { AppError } from '../../platform/http/errors.js';
import {
  listActiveItemIdsWithoutPrice,
  listActiveSizeIds,
  listSizeIds,
  listTierIdsWithoutPrice,
  lockTenantPrices,
} from './pizza-catalog.repository.js';

type SizePrice = PriceTier['prices'][number];

/**
 * Serializa, por tenant, as gravações que mexem em preço ou em tamanho ativo. Sem a trava,
 * ativar um tamanho e criar uma faixa sem o preço dele poderiam passar os dois. Chame no
 * começo da transação: o que for lido depois já enxerga o commit de quem tinha a trava.
 */
export function lockCatalogPrices(tx: TenantTx): Promise<void> {
  return lockTenantPrices(tx);
}

/** Lança size_not_found ou prices_incomplete. Preço de tamanho inativo é aceito. */
export async function assertCoversActiveSizes(
  tx: TenantTx,
  prices: readonly SizePrice[],
): Promise<void> {
  const known = new Set(await listSizeIds(tx));
  const unknown = prices.find((price) => !known.has(price.sizeId));
  if (unknown) {
    throw new AppError('size_not_found', [{ path: 'sizeId', issue: unknown.sizeId }]);
  }

  const priced = new Set(prices.map((price) => price.sizeId));
  const missing = (await listActiveSizeIds(tx)).filter((id) => !priced.has(id));
  if (missing.length > 0) {
    throw new AppError(
      'prices_incomplete',
      missing.map((issue) => ({ path: 'sizeId', issue })),
    );
  }
}

/** Para ativar um tamanho: faixas e itens ativos sem preço nele. */
export async function missingPricesForSize(tx: TenantTx, sizeId: string): Promise<ErrorDetail[]> {
  const tiers = await listTierIdsWithoutPrice(tx, sizeId);
  const items = await listActiveItemIdsWithoutPrice(tx, sizeId);
  return [
    ...tiers.map((issue) => ({ path: 'tierId', issue })),
    ...items.map((issue) => ({ path: 'itemId', issue })),
  ];
}
