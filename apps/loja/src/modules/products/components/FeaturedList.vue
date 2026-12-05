<script setup lang="ts">
// Os destaques no alto da loja (spec 004, D12): sabores levam ao montador, produtos ao diálogo.
import type { PublicProductCatalog } from '@foodflow/contracts';
import { RouterLink } from 'vue-router';
import type { FeaturedItem } from '@foodflow/store-core';
import SoldOutBadge from '../../../components/SoldOutBadge.vue';
import ProductCard from './ProductCard.vue';

defineProps<{ items: FeaturedItem[]; products: PublicProductCatalog }>();
defineEmits<{ open: [productId: string] }>();
</script>

<template>
  <section aria-labelledby="featured-title">
    <h2 id="featured-title" class="featured__title">Destaques</h2>
    <template
      v-for="item in items"
      :key="item.kind === 'flavor' ? item.flavor.id : item.product.id"
    >
      <component
        :is="item.flavor.soldOut ? 'div' : RouterLink"
        v-if="item.kind === 'flavor'"
        class="featured__flavor"
        v-bind="
          item.flavor.soldOut
            ? { 'aria-disabled': 'true' }
            : { to: { path: '/montar', query: { sabor: item.flavor.id } } }
        "
      >
        <span class="featured__text">
          <span class="featured__heading">
            <span class="featured__name">{{ item.flavor.name }}</span>
            <SoldOutBadge v-if="item.flavor.soldOut" />
          </span>
          <span v-if="item.flavor.description" class="featured__description">
            {{ item.flavor.description }}
          </span>
        </span>
        <img
          v-if="item.flavor.photoUrl"
          class="featured__photo"
          :src="item.flavor.photoUrl"
          alt=""
          width="80"
          height="80"
          loading="lazy"
        />
      </component>
      <ProductCard
        v-else
        :catalog="products"
        :product="item.product"
        @open="$emit('open', $event)"
      />
    </template>
  </section>
</template>

<style scoped>
.featured__title {
  margin: 24px 0 12px;
  font-size: 1.25rem;
  font-weight: 700;
  line-height: 1.4;
}

.featured__flavor {
  display: flex;
  gap: 12px;
  margin-bottom: 12px;
  padding: 16px;
  border: 1px solid var(--ff-color-border);
  border-radius: 12px;
  background: var(--ff-color-surface);
  color: inherit;
  text-decoration: none;
  overflow-wrap: anywhere;
}

.featured__text {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.featured__photo {
  flex: 0 0 auto;
  width: 80px;
  height: 80px;
  border-radius: 12px;
  object-fit: cover;
}

.featured__flavor[aria-disabled='true'] {
  opacity: 0.7;
}

.featured__heading {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.featured__name {
  font-size: 1rem;
  font-weight: 700;
  line-height: 1.5;
}

.featured__description {
  color: var(--ff-color-text-muted);
}
</style>
