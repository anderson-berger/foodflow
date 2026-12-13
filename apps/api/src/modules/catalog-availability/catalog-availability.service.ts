// Casos de uso do esgotado (spec 004, 9.3; decisão 196). Nada de HTTP aqui.
import type { AvailabilityResult, SetAvailabilityInput } from '@foodflow/contracts';
import { withTenant } from '../../platform/db/with-tenant.js';
import { AppError } from '../../platform/http/errors.js';
import type { ServiceContext } from '../../platform/http/service-context.js';
import {
  setMenuOptionItemSoldOut,
  setMenuProductSoldOut,
  setMenuVariantSoldOut,
} from '../menu/index.js';

const TARGETS = {
  menu_product: { write: setMenuProductSoldOut, notFound: 'product_not_found' },
  menu_variant: { write: setMenuVariantSoldOut, notFound: 'variant_not_found' },
  menu_option: { write: setMenuOptionItemSoldOut, notFound: 'option_not_found' },
} as const;

/** Grava o esgotado sem hora: fica até alguém desmarcar. */
export function setAvailability(
  ctx: ServiceContext,
  { target, id, soldOut }: SetAvailabilityInput,
): Promise<AvailabilityResult> {
  return withTenant(ctx, async (tx) => {
    const { write, notFound } = TARGETS[target];
    if (!(await write(tx, id, soldOut))) throw new AppError(notFound);
    return { target, id, soldOut };
  });
}
