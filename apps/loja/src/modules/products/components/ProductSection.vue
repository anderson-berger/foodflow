<script setup lang="ts">
// Uma categoria de produtos (spec 004, 10.2).
import type { PublicProductCatalog } from '@foodflow/contracts';
import { useQuasar } from 'quasar';
import { computed } from 'vue';
import ProductCard from './ProductCard.vue';

const props = defineProps<{
  catalog: PublicProductCatalog;
  category: PublicProductCatalog['categories'][number];
  /** A posição da categoria na loja: escolhe o tom da foto de reserva. */
  index: number;
}>();
defineEmits<{ open: [productId: string] }>();

const $q = useQuasar();
// A categoria não diz o que é: o tom gira entre bebida, doce e pizza (provisório).
const TONES = ['drink', 'sweet', 'pizza'] as const;
const tone = computed(() => TONES[props.index % TONES.length] ?? 'pizza');
</script>

<template>
  <section :aria-labelledby="`category-${category.id}`">
    <h2 :id="`category-${category.id}`" class="section__title" tabindex="-1">
      {{ category.name }}
    </h2>
    <div class="section__grid">
      <ProductCard
        v-for="product in category.products"
        :key="product.id"
        :catalog="catalog"
        :product="product"
        :layout="$q.screen.gt.sm ? 'column' : 'row'"
        :photo-tone="tone"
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
