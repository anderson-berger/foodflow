<script setup lang="ts">
// Uma categoria do cardápio com os produtos na ordem da spec 013, 4.3.
import type { PublicMenu } from '@foodflow/contracts';
import type { MenuCategory } from '@foodflow/store-core';
import { useQuasar } from 'quasar';
import MenuProductCard from './MenuProductCard.vue';

defineProps<{ menu: PublicMenu; category: MenuCategory; index: number }>();
defineEmits<{ open: [productId: string] }>();

const $q = useQuasar();
</script>

<template>
  <section :aria-labelledby="`category-${category.id}`">
    <h2 :id="`category-${category.id}`" class="section__title" tabindex="-1">
      {{ category.name }}
    </h2>
    <div class="section__grid">
      <MenuProductCard
        v-for="(product, position) in category.products"
        :key="product.id"
        :menu="menu"
        :product="product"
        :category-index="index"
        :color-index="position"
        :layout="$q.screen.gt.sm ? 'column' : 'row'"
        @open="$emit('open', $event)"
      />
    </div>
  </section>
</template>

<style scoped>
.section__title {
  /* As abas ficam fixas no topo: o título não pode parar embaixo delas. */
  scroll-margin-top: 64px;
  margin: var(--ff-space-6) 0 var(--ff-space-3);
  color: var(--ff-ink);
  font-family: var(--ff-font-display);
  font-size: 24px;
  font-weight: 700;
  line-height: 28px;
}
.section__title:focus {
  outline: none;
}
.section__grid {
  display: flex;
  flex-direction: column;
  gap: var(--ff-space-3);
}
@media (min-width: 1024px) {
  .section__grid {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: var(--ff-space-4);
  }
}
</style>
