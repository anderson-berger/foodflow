// Esgotado do catálogo (spec 004, 9.3; decisões 89 e 196).
import { z } from 'zod';

export const AvailabilityTarget = z.enum(['menu_product', 'menu_variant', 'menu_option']);
export type AvailabilityTarget = z.infer<typeof AvailabilityTarget>;

export const SetAvailabilityInput = z.object({
  target: AvailabilityTarget,
  id: z.uuid(),
  soldOut: z.boolean(),
});
export type SetAvailabilityInput = z.infer<typeof SetAvailabilityInput>;

/** A resposta: o esgotado como ficou gravado. */
export const AvailabilityResult = z.object({
  target: AvailabilityTarget,
  id: z.uuid(),
  soldOut: z.boolean(),
});
export type AvailabilityResult = z.infer<typeof AvailabilityResult>;
