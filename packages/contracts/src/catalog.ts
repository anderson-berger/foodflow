// Esgotado e configurações do catálogo (spec 004, 9.3; decisões 88 e 89).
import { z } from 'zod';
import { inputVersionOrNew } from './version.js';

export const SoldOutMode = z.enum(['next_day', 'manual']);
export type SoldOutMode = z.infer<typeof SoldOutMode>;

export const AvailabilityTarget = z.enum([
  'pizza_flavor',
  'pizza_option',
  'product',
  'product_variant',
  'product_option',
  'menu_product',
  'menu_variant',
  'menu_option',
]);
export type AvailabilityTarget = z.infer<typeof AvailabilityTarget>;

export const SetAvailabilityInput = z.object({
  target: AvailabilityTarget,
  id: z.uuid(),
  soldOut: z.boolean(),
});
export type SetAvailabilityInput = z.infer<typeof SetAvailabilityInput>;

/** A resposta: o esgotado como ficou gravado. until null com soldOut = até reativar. */
export const AvailabilityResult = z.object({
  target: AvailabilityTarget,
  id: z.uuid(),
  soldOut: z.boolean(),
  until: z.iso.datetime().nullable(),
});
export type AvailabilityResult = z.infer<typeof AvailabilityResult>;

/** version 0 = sem linha: vale o padrão next_day. */
export const CatalogSettings = z.object({
  soldOutMode: SoldOutMode,
  version: z.number().int().min(0),
  createdAt: z.iso.datetime().nullable(),
  updatedAt: z.iso.datetime().nullable(),
});
export type CatalogSettings = z.infer<typeof CatalogSettings>;

export const PutCatalogSettingsInput = z.object({
  version: inputVersionOrNew,
  soldOutMode: SoldOutMode,
});
export type PutCatalogSettingsInput = z.infer<typeof PutCatalogSettingsInput>;
