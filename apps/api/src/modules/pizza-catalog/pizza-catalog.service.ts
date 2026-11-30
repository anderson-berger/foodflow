// Leitura pública do catálogo e cálculo do pedido (spec 001, 6.1). Nada de HTTP neste arquivo.
import type {
  ErrorDetail,
  PizzaItemInput,
  PizzaQuote,
  PublicPizzaCatalog,
} from '@foodflow/contracts';
import { quotePizza } from '@foodflow/pizza-pricing';
import { withTenant } from '../../platform/db/with-tenant.js';
import { AppError } from '../../platform/http/errors.js';
import { resolvePublicTenant } from '../../platform/http/public-tenant.js';
import { toPublicCatalog } from './pizza-catalog.mapper.js';
import { loadActiveCatalog } from './pizza-catalog.repository.js';

/** O quotePizza devolve um objeto; a API responde no formato da seção 9 da spec 000. */
const toErrorDetails = (details?: Record<string, unknown>): ErrorDetail[] | undefined =>
  details && Object.entries(details).map(([path, value]) => ({ path, issue: String(value) }));

export async function getPublicCatalog(host: string): Promise<PublicPizzaCatalog> {
  const { tenantId } = await resolvePublicTenant(host);
  const rows = await withTenant({ tenantId, accountId: null }, loadActiveCatalog);
  return toPublicCatalog(rows);
}

/** Não grava nada (decisão 60). O cálculo roda fora da transação, com o catálogo já lido. */
export async function quote(host: string, input: PizzaItemInput): Promise<PizzaQuote> {
  const result = quotePizza(await getPublicCatalog(host), input);
  if (!result.ok) throw new AppError(result.error, toErrorDetails(result.details));
  return result.quote;
}
