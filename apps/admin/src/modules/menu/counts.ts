// Contagens da Configuração: produtos por categoria e uso dos ingredientes.
import type { StaffMenu } from '@foodflow/contracts';

type Products = StaffMenu['products'];

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

export const productsInCategory = (products: Products, categoryId: string): number =>
  products.filter((product) => product.categoryId === categoryId).length;

export const productsWithIngredient = (products: Products, ingredientId: string): number =>
  products.filter((product) => product.ingredientIds.includes(ingredientId)).length;

/** "3 produtos". */
export const productCountText = (count: number): string => plural(count, 'produto', 'produtos');

/** O texto da confirmação de excluir o ingrediente. */
export function deleteIngredientText(name: string, usedBy: number): string {
  return usedBy === 0
    ? `Excluir "${name}"?`
    : `Excluir "${name}"? Ele é usado em ${productCountText(usedBy)} e sai deles.`;
}
