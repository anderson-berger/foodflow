// Casos de uso do catálogo de produtos: a leitura pública e o cálculo (spec 004, 9.1).
// Nada de HTTP neste arquivo.
import type {
  ErrorDetail,
  ProductItemInput,
  ProductQuote,
  PublicProductCatalog,
} from '@foodflow/contracts';
import { quoteProduct as quoteProductPure } from '@foodflow/product-pricing';
import { withTenant } from '../../platform/db/with-tenant.js';
import { AppError } from '../../platform/http/errors.js';
import { resolvePublicTenant } from '../../platform/http/public-tenant.js';
import { toPublicProductCatalog } from './product-catalog.mapper.js';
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
