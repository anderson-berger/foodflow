<script setup lang="ts">
// Um produto na loja (spec 013, seção 9). De grade com divisão, o card leva ao montador;
// os outros abrem a página do produto. Esgotado: com o selo e sem abrir (spec 004, D6).
import type { PublicMenu } from '@foodflow/contracts';
import {
  isDivisible,
  isMenuProductOrderable,
  menuFromPriceCents,
  productOf,
  type MenuProduct,
} from '@foodflow/store-core';
import { computed } from 'vue';
import UiProductCard from '../../../ui/UiProductCard.vue';
import PizzaDrawing from '../../pizza-builder/components/PizzaDrawing.vue';
import { toneOfCategory } from '../../products/tone';

const props = defineProps<{
  menu: PublicMenu;
  product: MenuProduct;
  /** A posição da categoria na loja: escolhe o tom da foto de reserva. */
  categoryIndex: number;
  /** A posição do produto entre os de grade: escolhe a cor de reserva da fatia. */
  colorIndex?: number | undefined;
  layout?: 'row' | 'column' | undefined;
}>();
defineEmits<{ open: [productId: string] }>();

const found = computed(() => productOf(props.menu, props.product.id));
const grid = computed(() => found.value?.grid ?? null);
const orderable = computed(() => isMenuProductOrderable(props.menu, props.product.id));
const cents = computed(() => menuFromPriceCents(props.product));
/** "A partir de": vários tamanhos, ou várias variações à venda. */
const from = computed(
  () =>
    props.product.prices.length > 1 ||
    props.product.variants.filter((variant) => !variant.soldOut).length > 1,
);
const to = computed(() =>
  grid.value && isDivisible(grid.value)
    ? { path: '/montar', query: { produto: props.product.id } }
    : undefined,
);
const tone = computed(() => (grid.value ? 'pizza' : toneOfCategory(props.categoryIndex)));
const color = computed(
  () => props.product.color ?? `var(--ff-flavor-fallback-${((props.colorIndex ?? 0) % 8) + 1})`,
);
</script>

<template>
  <UiProductCard
    :name="product.name"
    :description="product.description || undefined"
    :price-cents="cents ?? undefined"
    :from="from"
    :photo-url="product.photoUrl ?? undefined"
    :photo-tone="tone"
    :unavailable="orderable ? undefined : 'Esgotado hoje'"
    :to="to"
    :layout="layout"
    @select="$emit('open', product.id)"
  >
    <template v-if="grid" #media>
      <!-- O nome já está no card: o desenho é só enfeite. -->
      <span class="menu-card__drawing" aria-hidden="true">
        <PizzaDrawing :slices="[{ color }]" :label="product.name" />
      </span>
    </template>
  </UiProductCard>
</template>

<style scoped>
.menu-card__drawing {
  display: block;
  width: 72px;
}
</style>
