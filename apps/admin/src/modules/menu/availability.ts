// O esgotado na lista (spec 016): etiqueta e regras de quem pode ter interruptor. Sem Vue.
import type {
  Availability,
  MenuCategory,
  MenuOptionGroup,
  MenuOptionItem,
  MenuProduct,
  MenuVariant,
} from '@foodflow/contracts';

/** "Esgotado", ou null se não está esgotado. Fica até alguém desmarcar (decisão 196). */
export const soldOutText = (availability: Availability): string | null =>
  availability.soldOut ? 'Esgotado' : null;

/** Produto inativo, ou de categoria inativa, já não aparece na loja: sem interruptor. */
export const productCanSoldOut = (product: MenuProduct, category: MenuCategory): boolean =>
  product.active && category.active;

/**
 * As variações com linha própria: só com mais de uma ativa (com uma só, o produto já basta).
 * Cada linha mostra o próprio esgotado: o produto esgotado esgota as variações na loja, mas não aqui.
 */
export const soldOutVariants = (product: MenuProduct): MenuVariant[] => {
  const active = product.variants.filter((variant) => variant.active);
  return active.length > 1 ? active : [];
};

/** O rótulo do interruptor: a variação leva o nome do produto. */
export const soldOutLabel = (name: string, parent?: string): string =>
  `${parent ? `${parent} ${name}` : name}: esgotado`;

/** A opção de combo segue a variação e o produto (decisão 173): não se esgota sozinha. */
export const optionFollowsProduct = (item: MenuOptionItem): boolean => item.variantId !== null;

/** Opção inativa, de grupo inativo ou de combo: sem interruptor. */
export const optionCanSoldOut = (item: MenuOptionItem, group: MenuOptionGroup): boolean =>
  item.active && group.active && !optionFollowsProduct(item);
