// Casos de uso do catálogo: a leitura pública e o cálculo (spec 001, 6.1) e o admin (6.2).
// Nada de HTTP neste arquivo.
import type {
  ErrorDetail,
  PizzaItemInput,
  PizzaQuote,
  PizzaSettings,
  PublicPizzaCatalog,
  PutPizzaSettingsInput,
  StaffPizzaCatalog,
} from '@foodflow/contracts';
import { quotePizza } from '@foodflow/pizza-pricing';
import { withTenant } from '../../platform/db/with-tenant.js';
import { AppError } from '../../platform/http/errors.js';
import { resolvePublicTenant } from '../../platform/http/public-tenant.js';
import type { ServiceContext } from '../../platform/http/service-context.js';
import { toPizzaSettings, toPublicCatalog, toStaffCatalog } from './pizza-catalog.mapper.js';
import {
  findSettings,
  insertSettings,
  loadActiveCatalog,
  loadFullCatalog,
  updateSettings,
} from './pizza-catalog.repository.js';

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

// ── Admin ──────────────────────────────────────────────────────────

export function getStaffCatalog(ctx: ServiceContext): Promise<StaffPizzaCatalog> {
  return withTenant(ctx, async (tx) => toStaffCatalog(await loadFullCatalog(tx)));
}

export function getSettings(ctx: ServiceContext): Promise<PizzaSettings> {
  return withTenant(ctx, async (tx) => toPizzaSettings(await findSettings(tx)));
}

/** version 0 cria a linha; senão, precisa bater. Não há 404: a configuração sempre existe. */
export function putSettings(
  ctx: ServiceContext,
  { version, ...values }: PutPizzaSettingsInput,
): Promise<PizzaSettings> {
  return withTenant(ctx, async (tx) => {
    const saved =
      version === 0 ? await insertSettings(tx, values) : await updateSettings(tx, version, values);
    if (!saved) throw new AppError('version_conflict');
    return toPizzaSettings(saved);
  });
}
