// Contratos do módulo Unidades (spec 000, 10.2).
import { z } from 'zod';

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
  addressLine: z.string().nullable(),
  isOpen: z.boolean(),
  version: z.number().int().positive(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type Unit = z.infer<typeof Unit>;

export const CreateUnitInput = z.object({
  name: unitName,
  phone: phone.nullable().default(null),
  addressLine: z.string().trim().max(200).nullable().default(null),
});
export type CreateUnitInput = z.infer<typeof CreateUnitInput>;

export const UpdateUnitInput = z
  .object({
    version: z.number().int().positive(),
    name: unitName.optional(),
    phone: phone.nullable().optional(),
    addressLine: z.string().trim().max(200).nullable().optional(),
  })
  .refine((v) => Object.keys(v).length > 1, { message: 'Nada para alterar' });
export type UpdateUnitInput = z.infer<typeof UpdateUnitInput>;

export const UnitIdParams = z.object({ unitId: z.uuid() });

/** Como o host é gravado em tenant_domains: minúsculo e sem porta. */
export const StoreHostParams = z.object({
  host: z
    .string()
    .max(253)
    .regex(/^[a-z0-9-]+(\.[a-z0-9-]+)*$/, 'Host em minúsculas, sem porta'),
});

export const PublicStore = z.object({
  storeName: z.string(),
  units: z.array(Unit.pick({ id: true, name: true, phone: true, addressLine: true, isOpen: true })),
});
export type PublicStore = z.infer<typeof PublicStore>;
