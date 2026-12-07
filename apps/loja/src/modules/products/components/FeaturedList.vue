<script setup lang="ts">
// Os destaques no alto da loja (spec 004, D12): sabores levam ao montador, produtos ao diálogo.
// Uma faixa rolável de cards em coluna (spec 003, 7.1; decisão 128).
import type { PublicPizzaCatalog, PublicProductCatalog } from '@foodflow/contracts';
import type { FeaturedItem } from '@foodflow/store-core';
import { toneOfCategory } from '../tone';
import FlavorCard from '../../pizza-builder/components/FlavorCard.vue';
import ProductCard from './ProductCard.vue';

const props = defineProps<{
  items: FeaturedItem[];
  products: PublicProductCatalog;
  /** Os sabores em destaque mostram preço e faixa a partir dele. */
  pizza: PublicPizzaCatalog | null;
}>();
defineEmits<{ open: [productId: string] }>();

/** O mesmo tom do diálogo: o da categoria do produto no catálogo. */
function toneOf(productId: string) {
  const index = props.products.categories.findIndex((category) =>
    category.products.some((candidate) => candidate.id === productId),
  );
  return toneOfCategory(Math.max(index, 0));
}
</script>

<template>
  <section aria-labelledby="featured-title">
    <h2 id="featured-title" class="featured__title" tabindex="-1">Destaques</h2>
    <div class="featured__strip">
      <template
        v-for="item in items"
        :key="item.kind === 'flavor' ? item.flavor.id : item.product.id"
      >
        <div v-if="item.kind === 'flavor' && pizza" class="featured__item">
          <FlavorCard :catalog="pizza" :flavor="item.flavor" layout="column" />
        </div>
        <div v-else-if="item.kind === 'product'" class="featured__item">
          <ProductCard
            :catalog="products"
            :product="item.product"
            layout="column"
            :photo-tone="toneOf(item.product.id)"
            @open="$emit('open', $event)"
          />
        </div>
      </template>
    </div>
  </section>
</template>

<style scoped>
.featured__title {
  /* As abas ficam fixas no topo: o título não pode parar embaixo delas. */
  scroll-margin-top: 64px;
  margin: var(--ff-space-6) 0 var(--ff-space-3);
  color: var(--ff-ink);
  font-family: var(--ff-font-display);
  font-size: 24px;
  font-weight: 700;
  line-height: 28px;
}
.featured__title:focus {
  outline: none;
}
.featured__strip {
  display: flex;
  gap: var(--ff-space-3);
  /* No celular, a faixa vai até a borda direita: o último card cortado mostra que rola. */
  margin-right: calc(-1 * var(--ff-space-4));
  /* Folga para a sombra dos cards não ser cortada. */
  padding: var(--ff-space-1) var(--ff-space-4) var(--ff-space-2) var(--ff-space-1);
  margin-left: calc(-1 * var(--ff-space-1));
  overflow-x: auto;
  scroll-snap-type: x mandatory;
  scrollbar-width: none;
}
.featured__strip::-webkit-scrollbar {
  display: none;
}
.featured__item {
  flex: none;
  width: 200px;
  scroll-snap-align: start;
}
.featured__item > :deep(.ui-card) {
  height: 100%;
}
@media (min-width: 1024px) {
  .featured__strip {
    margin-right: calc(-1 * var(--ff-space-1));
    padding-right: var(--ff-space-1);
  }
  .featured__item {
    width: 240px;
  }
}
</style>
