// O esgotado na lista (spec 016): etiqueta e regras de quem pode ter interruptor. Sem Vue.
import type {
  Availability,
  MenuCategory,
  MenuOptionGroup,
  MenuOptionItem,
  MenuProduct,
  MenuVariant,
} from '@foodflow/contracts';

const TIME_ZONE = 'America/Sao_Paulo';

/** "Volta às 05:00" (hora de until em America/Sao_Paulo), "Até reativar", ou null se não está esgotado. */
export function availabilityLabel(
  availability: Pick<Availability, 'soldOut' | 'until'>,
): string | null {
  if (!availability.soldOut) return null;
  if (!availability.until) return 'Até reativar';
  const time = new Date(availability.until).toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone: TIME_ZONE,
  });
  return `Volta às ${time}`;
}

/** "Esgotado · Volta às 05:00", ou null se não está esgotado. */
export function soldOutText(availability: Pick<Availability, 'soldOut' | 'until'>): string | null {
  const label = availabilityLabel(availability);
  return label === null ? null : `Esgotado · ${label}`;
}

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
