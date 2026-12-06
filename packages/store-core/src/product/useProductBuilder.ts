// A escolha de um produto (spec 004, 10.1): variação e opções. O preço e as regras vêm do
// product-pricing, o mesmo cálculo do servidor.
import type { ProductItemInput, PublicProductCatalog } from '@foodflow/contracts';
import {
  findProduct,
  groupsOf,
  isOrderable,
  quoteProduct,
  type CatalogGroup,
} from '@foodflow/product-pricing';
import { MAX_ITEM_QUANTITY } from '../cart/useCartQuantity.js';
import { computed, readonly, shallowRef, type Ref } from 'vue';

export function useProductBuilder(catalog: Ref<PublicProductCatalog>, productId: string) {
  const product = computed(() => findProduct(catalog.value, productId));
  const groups = computed<CatalogGroup[]>(() =>
    product.value ? groupsOf(catalog.value, product.value) : [],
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

  const groupOf = (itemId: string): CatalogGroup | undefined =>
    groups.value.find((group) => group.items.some((item) => item.id === itemId));

  function toggleOption(itemId: string) {
    const group = groupOf(itemId);
    if (!group) return;
    const next = new Set(options.value);
    if (next.has(itemId)) {
      // Desligar sempre pode, mesmo num grupo obrigatório.
      next.delete(itemId);
    } else {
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

  const input = computed<ProductItemInput>(() => ({
    productId,
    variantId: variantId.value,
    // Na ordem do catálogo (grupos do produto e, dentro, a do grupo), e não a do toque.
    options: groups.value.flatMap((group) =>
      group.items.filter((item) => options.value.has(item.id)).map((item) => ({ itemId: item.id })),
    ),
    quantity: quantity.value,
  }));

  const result = computed(() => quoteProduct(catalog.value, input.value));
  const orderable = computed(() => isOrderable(catalog.value, productId));

  /** Depois de recarregar o catálogo: tira o que sumiu ou esgotou. */
  function pruneUnavailable() {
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
    pruneUnavailable,
  };
}

export type ProductBuilder = ReturnType<typeof useProductBuilder>;
