<script setup lang="ts">
// Uma categoria de produtos (spec 004, 10.2).
import type { PublicProductCatalog } from '@foodflow/contracts';
import ProductCard from './ProductCard.vue';

defineProps<{
  catalog: PublicProductCatalog;
  category: PublicProductCatalog['categories'][number];
}>();
defineEmits<{ open: [productId: string] }>();
</script>

<template>
  <section :aria-labelledby="`category-${category.id}`">
    <h2 :id="`category-${category.id}`" class="section__title">{{ category.name }}</h2>
    <ProductCard
      v-for="product in category.products"
      :key="product.id"
      :catalog="catalog"
      :product="product"
      @open="$emit('open', $event)"
    />
  </section>
</template>

<style scoped>
.section__title {
  margin: 24px 0 12px;
  font-size: 1.25rem;
  font-weight: 700;
  line-height: 1.4;
}
</style>
