// O código do cupom salvo no aparelho (spec 008, 9). Chave própria: o cupom pode existir
// com o carrinho vazio. Nada aqui lança: sem localStorage, o código fica só em memória.
import { z } from 'zod';
import { CART_TTL_MS } from './storage.js';

export const COUPON_STORAGE_KEY = 'ff.coupon.v1';

const SavedCoupon = z.object({
  savedAt: z.number().int().nonnegative(),
  code: z.string().min(1),
});

function storage(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

/** Apaga o código salvo. */
export function forgetCoupon() {
  try {
    storage()?.removeItem(COUPON_STORAGE_KEY);
  } catch {
    // Sem acesso: não há o que apagar.
  }
}

/** O código salvo, ou null se não houver, não prestar ou estiver vencido (e aí apaga). */
export function loadCoupon(now = Date.now()): string | null {
  let raw: string | null;
  try {
    raw = storage()?.getItem(COUPON_STORAGE_KEY) ?? null;
  } catch {
    return null;
  }
  if (raw === null) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    forgetCoupon();
    return null;
  }
  const result = SavedCoupon.safeParse(parsed);
  if (!result.success || now - result.data.savedAt > CART_TTL_MS) {
    forgetCoupon();
    return null;
  }
  return result.data.code;
}

export function saveCoupon(code: string, now = Date.now()) {
  try {
    storage()?.setItem(COUPON_STORAGE_KEY, JSON.stringify({ savedAt: now, code }));
  } catch {
    // Cota cheia ou acesso negado: o código segue só em memória.
  }
}
