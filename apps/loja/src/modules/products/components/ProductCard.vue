<script setup lang="ts">
// Um produto na loja (spec 004, 10.2). Esgotado: com o selo e sem abrir o diálogo (D6).
import type { PublicProductCatalog } from '@foodflow/contracts';
import type { CatalogProduct } from '@foodflow/product-pricing';
import { computed } from 'vue';
import { formatCents, isOrderable, productFromPriceCents } from '@foodflow/store-core';
import SoldOutBadge from '../../../components/SoldOutBadge.vue';

const props = defineProps<{ catalog: PublicProductCatalog; product: CatalogProduct }>();
defineEmits<{ open: [productId: string] }>();

const orderable = computed(() => isOrderable(props.catalog, props.product.id));

const price = computed(() => {
  const cents = productFromPriceCents(props.product);
  if (cents === null) return null;
  const available = props.product.variants.filter((variant) => !variant.soldOut);
  return available.length > 1 ? `a partir de ${formatCents(cents)}` : formatCents(cents);
});
</script>

<template>
  <button type="button" class="product" :disabled="!orderable" @click="$emit('open', product.id)">
    <span class="product__text">
      <span class="product__heading">
        <span class="product__name">{{ product.name }}</span>
        <SoldOutBadge v-if="!orderable" />
      </span>
      <span v-if="product.description" class="product__description">{{ product.description }}</span>
      <span v-if="price" class="product__price">{{ price }}</span>
    </span>
    <img
      v-if="product.photoUrl"
      class="product__photo"
      :src="product.photoUrl"
      alt=""
      width="80"
      height="80"
      loading="lazy"
    />
  </button>
</template>

<style scoped>
.product {
  display: flex;
  gap: 12px;
  width: 100%;
  margin-bottom: 12px;
  padding: 16px;
  border: 1px solid var(--ff-color-border);
  border-radius: 12px;
  background: var(--ff-color-surface);
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
  overflow-wrap: anywhere;
}

.product__text {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.product__photo {
  flex: 0 0 auto;
  width: 80px;
  height: 80px;
  border-radius: 12px;
  object-fit: cover;
}

.product:disabled {
  cursor: default;
  opacity: 0.7;
}

.product__heading {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.product__name {
  font-size: 1rem;
  font-weight: 700;
  line-height: 1.5;
}

.product__description {
  color: var(--ff-color-text-muted);
}

.product__price {
  font-weight: 500;
}
</style>
