// /api/staff/pizza (spec 001, 6.2).
import {
  OptionGroup,
  OptionItem,
  PizzaFlavor,
  PizzaSettings,
  PizzaSize,
  PriceTier,
  StaffPizzaCatalog,
  type ConfirmImageInput,
  type CreateOptionGroupInput,
  type CreateOptionItemInput,
  type CreatePizzaFlavorInput,
  type CreatePizzaSizeInput,
  type CreatePriceTierInput,
  type PutPizzaSettingsInput,
  type UpdateOptionGroupInput,
  type UpdateOptionItemInput,
  type UpdatePizzaFlavorInput,
  type UpdatePizzaSizeInput,
  type UpdatePriceTierInput,
} from '@foodflow/contracts';
import type { z } from 'zod';
import type { Request } from './http.js';

/** Na criação, os campos com padrão no contrato podem ser omitidos. */
export type NewPizzaSize = z.input<typeof CreatePizzaSizeInput>;
export type NewPriceTier = z.input<typeof CreatePriceTierInput>;
export type NewPizzaFlavor = z.input<typeof CreatePizzaFlavorInput>;
export type NewOptionGroup = z.input<typeof CreateOptionGroupInput>;
export type NewOptionItem = z.input<typeof CreateOptionItemInput>;

const base = '/staff/pizza';
const at = (kind: string, id: string) => `${base}/${kind}/${encodeURIComponent(id)}`;

export function pizzaStaffApi(request: Request) {
  return {
    getStaffPizzaCatalog: () => request(`${base}/catalog`, StaffPizzaCatalog),

    createPizzaSize: (input: NewPizzaSize) =>
      request(`${base}/sizes`, PizzaSize, { method: 'POST', body: input }),
    updatePizzaSize: (sizeId: string, input: UpdatePizzaSizeInput) =>
      request(at('sizes', sizeId), PizzaSize, { method: 'PATCH', body: input }),

    createPriceTier: (input: NewPriceTier) =>
      request(`${base}/tiers`, PriceTier, { method: 'POST', body: input }),
    updatePriceTier: (tierId: string, input: UpdatePriceTierInput) =>
      request(at('tiers', tierId), PriceTier, { method: 'PATCH', body: input }),

    createPizzaFlavor: (input: NewPizzaFlavor) =>
      request(`${base}/flavors`, PizzaFlavor, { method: 'POST', body: input }),
    updatePizzaFlavor: (flavorId: string, input: UpdatePizzaFlavorInput) =>
      request(at('flavors', flavorId), PizzaFlavor, { method: 'PATCH', body: input }),

    putFlavorPhoto: (flavorId: string, input: ConfirmImageInput) =>
      request(`${at('flavors', flavorId)}/photo`, PizzaFlavor, { method: 'PUT', body: input }),
    deleteFlavorPhoto: (flavorId: string) =>
      request(`${at('flavors', flavorId)}/photo`, PizzaFlavor, { method: 'DELETE' }),

    createOptionGroup: (input: NewOptionGroup) =>
      request(`${base}/option-groups`, OptionGroup, { method: 'POST', body: input }),
    updateOptionGroup: (groupId: string, input: UpdateOptionGroupInput) =>
      request(at('option-groups', groupId), OptionGroup, { method: 'PATCH', body: input }),

    createOptionItem: (groupId: string, input: NewOptionItem) =>
      request(`${at('option-groups', groupId)}/items`, OptionItem, {
        method: 'POST',
        body: input,
      }),
    updateOptionItem: (itemId: string, input: UpdateOptionItemInput) =>
      request(at('option-items', itemId), OptionItem, { method: 'PATCH', body: input }),

    getPizzaSettings: () => request(`${base}/settings`, PizzaSettings),
    putPizzaSettings: (input: PutPizzaSettingsInput) =>
      request(`${base}/settings`, PizzaSettings, { method: 'PUT', body: input }),
  };
}
