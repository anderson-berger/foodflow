// O cliente no aparelho (spec 006, 10.2): nome, telefone e o último endereço. Nada aqui
// lança: sem localStorage, o formulário só não vem preenchido.
import { z } from 'zod';

export const CUSTOMER_STORAGE_KEY = 'ff.customer.v1';

const Address = z.object({
  neighborhoodId: z.string().nullable(),
  addressLine: z.string(),
  addressDetails: z.string(),
});
const SavedCustomer = z.object({
  name: z.string(),
  phone: z.string(),
  address: Address.nullable(),
});
export type SavedCustomer = z.infer<typeof SavedCustomer>;

function storage(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

export function loadCustomer(): SavedCustomer | null {
  try {
    const raw = storage()?.getItem(CUSTOMER_STORAGE_KEY) ?? null;
    if (raw === null) return null;
    const result = SavedCustomer.safeParse(JSON.parse(raw));
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

/** Sem `address` (pedido de retirada), o endereço que já estava salvo continua. */
export function saveCustomer(customer: {
  name: string;
  phone: string;
  address?: z.infer<typeof Address>;
}) {
  try {
    const address = customer.address ?? loadCustomer()?.address ?? null;
    storage()?.setItem(
      CUSTOMER_STORAGE_KEY,
      JSON.stringify({ name: customer.name, phone: customer.phone, address }),
    );
  } catch {
    // Cota cheia ou acesso negado: o cliente digita de novo na próxima vez.
  }
}

export function forgetCustomer() {
  try {
    storage()?.removeItem(CUSTOMER_STORAGE_KEY);
  } catch {
    // Sem acesso: não há o que apagar.
  }
}
