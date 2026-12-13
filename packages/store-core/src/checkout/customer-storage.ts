// O cliente no aparelho (spec 006, 10.2; spec 025): nome, telefone e o último endereço. Nada aqui
// lança: sem localStorage, o formulário só não vem preenchido.
import { z } from 'zod';

export const CUSTOMER_STORAGE_KEY = 'ff.customer.v2';
/** O formato antigo, com o endereço em texto só. Dele se aproveitam nome e telefone. */
const LEGACY_STORAGE_KEY = 'ff.customer.v1';

const Address = z.object({
  neighborhoodId: z.string().nullable(),
  postalCode: z.string(),
  street: z.string(),
  number: z.string(),
  complement: z.string(),
  district: z.string(),
  city: z.string(),
  state: z.string(),
});
export type SavedAddress = z.infer<typeof Address>;
const SavedCustomer = z.object({
  name: z.string(),
  phone: z.string(),
  address: Address.nullable(),
});
export type SavedCustomer = z.infer<typeof SavedCustomer>;
const LegacyCustomer = z.object({ name: z.string(), phone: z.string() });

function storage(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

function write(customer: SavedCustomer) {
  try {
    storage()?.setItem(CUSTOMER_STORAGE_KEY, JSON.stringify(customer));
  } catch {
    // Cota cheia ou acesso negado: o cliente digita de novo na próxima vez.
  }
}

/** Sem o v2, aproveita nome e telefone do v1, grava o v2 e apaga o v1. */
function migrateLegacy(): SavedCustomer | null {
  try {
    const raw = storage()?.getItem(LEGACY_STORAGE_KEY) ?? null;
    if (raw === null) return null;
    const result = LegacyCustomer.safeParse(JSON.parse(raw));
    if (!result.success) return null;
    const customer: SavedCustomer = { ...result.data, address: null };
    write(customer);
    storage()?.removeItem(LEGACY_STORAGE_KEY);
    return customer;
  } catch {
    return null;
  }
}

export function loadCustomer(): SavedCustomer | null {
  try {
    const raw = storage()?.getItem(CUSTOMER_STORAGE_KEY) ?? null;
    if (raw === null) return migrateLegacy();
    const result = SavedCustomer.safeParse(JSON.parse(raw));
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

/** Sem `address` (pedido de retirada), o endereço que já estava salvo continua. */
export function saveCustomer(customer: { name: string; phone: string; address?: SavedAddress }) {
  const address = customer.address ?? loadCustomer()?.address ?? null;
  write({ name: customer.name, phone: customer.phone, address });
}

export function forgetCustomer() {
  try {
    storage()?.removeItem(CUSTOMER_STORAGE_KEY);
    storage()?.removeItem(LEGACY_STORAGE_KEY);
  } catch {
    // Sem acesso: não há o que apagar.
  }
}
