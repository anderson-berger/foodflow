// A escolha de um produto sem grade (spec 013, 4.5 e 4.6; molde do useProductBuilder):
// variação e opções, inclusive a opção de combo. O preço e as regras vêm do menu-pricing,
// o mesmo cálculo do servidor.
import type { PublicMenu, VariantItemInput } from '@foodflow/contracts';
import { quoteItem } from '@foodflow/menu-pricing';
import { computed, readonly, shallowRef, type Ref } from 'vue';
import { MAX_ITEM_QUANTITY } from '../cart/useCartQuantity.js';
import { groupsOfItem, isOrderable, productOf, type MenuGroup } from './menu.js';

export function useVariantBuilder(menu: Ref<PublicMenu>, productId: string) {
  const ref = computed(() => productOf(menu.value, productId));
  const product = computed(() => ref.value?.product);
  const groups = computed<MenuGroup[]>(() =>
    ref.value ? groupsOfItem(menu.value, [ref.value]) : [],
  );

  /** O id da primeira variação não esgotada, ou '' se não houver. */
  const firstAvailableVariantId = () =>
    product.value?.variants.find((variant) => !variant.soldOut)?.id ?? '';

  const variantId = shallowRef(firstAvailableVariantId());
  const options = shallowRef<ReadonlySet<string>>(new Set());

  function selectVariant(id: string) {
    const variant = product.value?.variants.find((candidate) => candidate.id === id);
    if (variant && !variant.soldOut) variantId.value = id;
  }

  const groupOf = (itemId: string): MenuGroup | undefined =>
    groups.value.find((group) => group.items.some((item) => item.id === itemId));

  function toggleOption(itemId: string) {
    const group = groupOf(itemId);
    if (!group) return;
    const next = new Set(options.value);
    if (next.has(itemId)) {
      // Desligar sempre pode, mesmo num grupo obrigatório.
      next.delete(itemId);
    } else {
      // No combo, o soldOut da opção já inclui o produto e a variação esgotados.
      if (group.items.find((item) => item.id === itemId)?.soldOut) return;
      const chosen = group.items.filter((item) => next.has(item.id));
      if (group.maxSelect === 1) chosen.forEach((item) => next.delete(item.id));
      else if (chosen.length >= group.maxSelect) return;
      next.add(itemId);
    }
    options.value = next;
  }

  const quantity = shallowRef(1);

  /** Limita a 1..MAX_ITEM_QUANTITY, o limite do contrato. */
  function setQuantity(n: number) {
    quantity.value = Math.min(Math.max(Math.trunc(n) || 1, 1), MAX_ITEM_QUANTITY);
  }

  const input = computed<VariantItemInput>(() => ({
    kind: 'variant',
    productId,
    variantId: variantId.value,
    // Na ordem dos grupos do item e, dentro, a do grupo, e não a do toque.
    options: groups.value.flatMap((group) =>
      group.items.filter((item) => options.value.has(item.id)).map((item) => ({ itemId: item.id })),
    ),
    quantity: quantity.value,
  }));

  const result = computed(() => quoteItem(menu.value, input.value));
  const orderable = computed(() => isOrderable(menu.value, productId));

  /** Depois de recarregar o cardápio: tira o que sumiu ou esgotou. */
  function prune() {
    const current = product.value?.variants.find((variant) => variant.id === variantId.value);
    if (!current || current.soldOut) variantId.value = firstAvailableVariantId();
    const stillAvailable = (itemId: string) =>
      groups.value.some((group) => group.items.some((item) => item.id === itemId && !item.soldOut));
    options.value = new Set([...options.value].filter(stillAvailable));
  }

  return {
    product,
    groups,
    variantId: readonly(variantId),
    selectVariant,
    options: computed<ReadonlySet<string>>(() => options.value),
    toggleOption,
    quantity: readonly(quantity),
    setQuantity,
    input,
    result,
    orderable,
    prune,
  };
}

export type VariantBuilder = ReturnType<typeof useVariantBuilder>;
