// Contratos do módulo Unidades (spec 000, 10.2).
import { z } from 'zod';
import { Address, AddressInput } from './address.js';
import { PublicAppearance } from './appearance.js';
import { PublicCoupon } from './coupons.js';
import { OpeningStatus, PublicUnitOperation } from './operation.js';
import { inputVersion } from './version.js';

const phone = z
  .string()
  .trim()
  .regex(/^\d{10,11}$/, 'DDD + número, só dígitos');

// O min() do Zod conta unidades UTF-16 ("🍕" vale 2); o check do banco conta caracteres (vale 1).
const unitName = z
  .string()
  .trim()
  .max(80)
  .refine((v) => Array.from(v).length >= 2, { message: 'Mínimo de 2 caracteres' });

export const Unit = z.object({
  id: z.uuid(),
  name: z.string(),
  phone: z.string().nullable(),
  addressLine: z.string().nullable(), // texto montado pelo servidor a partir de address
  address: Address.nullable(), // nulo na loja antiga, que só tem o texto
  isOpen: z.boolean(), // sempre igual a status.open; a coluna is_open não é mais lida
  status: OpeningStatus,
  pausedUntil: z.iso.datetime().nullable(),
  version: z.number().int().positive(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type Unit = z.infer<typeof Unit>;

export const CreateUnitInput = z.object({
  name: unitName,
  phone: phone.nullable().default(null),
  address: AddressInput.nullable().default(null),
});
export type CreateUnitInput = z.infer<typeof CreateUnitInput>;

export const UpdateUnitInput = z
  .object({
    version: inputVersion,
    name: unitName.optional(),
    phone: phone.nullable().optional(),
    address: AddressInput.nullable().optional(),
  })
  .refine((v) => Object.keys(v).length > 1, { message: 'Nada para alterar' });
export type UpdateUnitInput = z.infer<typeof UpdateUnitInput>;

export const UnitIdParams = z.object({ unitId: z.uuid() });

export const PublicStore = z.object({
  storeName: z.string(),
  appearance: PublicAppearance,
  units: z.array(
    Unit.pick({ id: true, name: true, phone: true, addressLine: true, isOpen: true })
      .extend({
        // Pré-preenchem cidade e UF no checkout (spec 025); nulos na loja sem endereço.
        city: z.string().nullable(),
        state: z.string().nullable(),
      })
      .extend(PublicUnitOperation.shape),
  ),
  featuredCoupon: PublicCoupon.nullable(),
});
export type PublicStore = z.infer<typeof PublicStore>;
