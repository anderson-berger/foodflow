// Os pedidos feitos neste aparelho (spec 006, 10.2): até 10, o mais novo primeiro. Quem
// lê é a página do pedido. Nada aqui lança.
import { TrackingToken } from '@foodflow/contracts';
import { z } from 'zod';

export const ORDERS_STORAGE_KEY = 'ff.orders.v1';
export const MAX_SAVED_ORDERS = 10;

const SavedOrder = z.object({
  token: TrackingToken,
  number: z.number().int().min(1),
  createdAt: z.string(),
});
export type SavedOrder = z.infer<typeof SavedOrder>;

function storage(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

export function loadOrders(): SavedOrder[] {
  try {
    const raw = storage()?.getItem(ORDERS_STORAGE_KEY) ?? null;
    if (raw === null) return [];
    const result = z.array(SavedOrder).safeParse(JSON.parse(raw));
    return result.success ? result.data : [];
  } catch {
    return [];
  }
}

export function addOrder(order: SavedOrder) {
  const kept = loadOrders().filter((saved) => saved.token !== order.token);
  try {
    storage()?.setItem(
      ORDERS_STORAGE_KEY,
      JSON.stringify([order, ...kept].slice(0, MAX_SAVED_ORDERS)),
    );
  } catch {
    // Cota cheia ou acesso negado: o pedido segue gravado no servidor.
  }
}

export const findOrder = (token: string): SavedOrder | undefined =>
  loadOrders().find((order) => order.token === token);

/** Tira o pedido do aparelho (o servidor não o conhece mais). */
export function forgetOrder(token: string) {
  try {
    storage()?.setItem(
      ORDERS_STORAGE_KEY,
      JSON.stringify(loadOrders().filter((saved) => saved.token !== token)),
    );
  } catch {
    // Acesso negado: o atalho some na próxima leitura bem-sucedida.
  }
}
