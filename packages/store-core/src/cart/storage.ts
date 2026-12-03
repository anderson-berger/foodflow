// O carrinho salvo no aparelho (tarefa 003/T05). Nada aqui lança: sem localStorage, o
// carrinho continua só em memória.
import { PizzaQuote, ProductQuote } from '@foodflow/contracts';
import { z } from 'zod';

export const CART_STORAGE_KEY = 'ff.cart.v1';
export const CART_TTL_MS = 24 * 60 * 60 * 1000;

// Um item sem kind é pizza: o formato da 003-T05 (spec 004, decisão 91).
const PizzaItem = z.object({
  id: z.string().min(1),
  kind: z.literal('pizza').default('pizza'),
  sizeName: z.string(),
  quote: PizzaQuote,
});
const ProductItem = z.object({
  id: z.string().min(1),
  kind: z.literal('product'),
  quote: ProductQuote,
});
const SavedCart = z.object({
  savedAt: z.number().int().nonnegative(),
  items: z.array(z.union([ProductItem, PizzaItem])),
});
export type SavedItem = z.infer<typeof SavedCart>['items'][number];

function storage(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

function forget() {
  try {
    storage()?.removeItem(CART_STORAGE_KEY);
  } catch {
    // Sem acesso: não há o que apagar.
  }
}

/** Os itens salvos, ou [] se não houver, não prestar ou estiver vencido (e aí apaga). */
export function loadCart(now = Date.now()): SavedItem[] {
  let raw: string | null;
  try {
    raw = storage()?.getItem(CART_STORAGE_KEY) ?? null;
  } catch {
    return [];
  }
  if (raw === null) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    forget();
    return [];
  }
  const result = SavedCart.safeParse(parsed);
  if (!result.success || now - result.data.savedAt > CART_TTL_MS) {
    forget();
    return [];
  }
  return result.data.items;
}

/** Grava os itens; com a lista vazia, apaga a chave. */
export function saveCart(items: readonly SavedItem[], now = Date.now()) {
  if (items.length === 0) return forget();
  try {
    storage()?.setItem(CART_STORAGE_KEY, JSON.stringify({ savedAt: now, items }));
  } catch {
    // Cota cheia ou acesso negado: o carrinho segue só em memória.
  }
}
