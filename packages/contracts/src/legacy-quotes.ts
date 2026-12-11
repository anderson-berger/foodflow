// Retrato dos pedidos antigos (decisão 176): os itens `pizza` e `product` já gravados
// continuam abrindo no painel. Não há mais entrada nem cotação desses tipos.
import { z } from 'zod';
import { PricingRule } from './menu.js';

const cents = z.number().int().min(0);
const position = z.number().int().min(0).max(3);

export const PizzaQuote = z.object({
  pricingRule: PricingRule,
  baseCents: cents,
  optionsCents: cents,
  unitPriceCents: cents,
  totalCents: cents,
  summary: z.string(), // "2/3 Calabresa · 1/3 Margherita"
  fractions: z.array(
    z.object({ position, flavorId: z.uuid(), flavorName: z.string(), label: z.string() }),
  ),
  options: z.array(
    z.object({
      itemId: z.uuid(),
      name: z.string(),
      groupId: z.uuid(),
      fractions: z.array(position).nullable(), // null = pizza inteira
      priceCents: cents, // já com a regra full/proportional aplicada
    }),
  ),
});
export type PizzaQuote = z.infer<typeof PizzaQuote>;

export const ProductQuote = z.object({
  productId: z.uuid(),
  productName: z.string(),
  variantId: z.uuid(),
  variantName: z.string().nullable(), // null quando o produto tem uma variação ativa só (7.2)
  options: z.array(
    z.object({ itemId: z.uuid(), name: z.string(), groupId: z.uuid(), priceCents: cents }),
  ),
  unitPriceCents: cents,
  totalCents: cents,
  summary: z.string(), // "Coca-Cola · 2 L", "X-Bacon + Cheddar, Ovo"
});
export type ProductQuote = z.infer<typeof ProductQuote>;
