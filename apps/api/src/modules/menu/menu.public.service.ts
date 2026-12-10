// Cardápio público e cotação (spec 013, seções 4.6 e 6). Nada de HTTP neste arquivo.
import type { ErrorDetail, MenuItemInput, MenuQuote, PublicMenu } from '@foodflow/contracts';
import { quoteItem } from '@foodflow/menu-pricing';
import { withTenant, type TenantTx } from '../../platform/db/with-tenant.js';
import { AppError } from '../../platform/http/errors.js';
import { resolvePublicTenant } from '../../platform/http/public-tenant.js';
import { toPublicMenu } from './menu.public.mapper.js';
import { loadMenuRows } from './menu.public.repository.js';

/** O quoteItem devolve um objeto; a API responde no formato da seção 9 da spec 000. */
const toErrorDetails = (details?: Record<string, unknown>): ErrorDetail[] | undefined =>
  details && Object.entries(details).map(([path, value]) => ({ path, issue: String(value) }));

/** O cardápio público lido no tx de quem chama (o pedido, spec 006, P2). */
export async function loadPublicMenu(tx: TenantTx): Promise<PublicMenu> {
  return toPublicMenu(await loadMenuRows(tx));
}

export async function getPublicMenu(host: string): Promise<PublicMenu> {
  const { tenantId } = await resolvePublicTenant(host);
  return withTenant({ tenantId, accountId: null }, loadPublicMenu);
}

/** Não grava nada (decisão 60). O cálculo roda fora da transação, com o cardápio já lido. */
export async function quoteMenuItem(host: string, input: MenuItemInput): Promise<MenuQuote> {
  const result = quoteItem(await getPublicMenu(host), input);
  if (!result.ok) throw new AppError(result.error, toErrorDetails(result.details));
  return result.quote;
}
