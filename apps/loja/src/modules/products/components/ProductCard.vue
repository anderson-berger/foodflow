<script setup lang="ts">
// Um produto na loja (spec 004, 10.2). Esgotado: com o selo e sem abrir o diálogo (D6).
import type { PublicProductCatalog } from '@foodflow/contracts';
import type { CatalogProduct } from '@foodflow/product-pricing';
import { computed } from 'vue';
import { isOrderable, productFromPriceCents } from '@foodflow/store-core';
import UiProductCard from '../../../ui/UiProductCard.vue';

const props = defineProps<{
  catalog: PublicProductCatalog;
  product: CatalogProduct;
  layout?: 'row' | 'column' | undefined;
  photoTone?: 'pizza' | 'drink' | 'sweet' | undefined;
}>();
defineEmits<{ open: [productId: string] }>();

const orderable = computed(() => isOrderable(props.catalog, props.product.id));
const cents = computed(() => productFromPriceCents(props.product));
const from = computed(
  () => props.product.variants.filter((variant) => !variant.soldOut).length > 1,
);
</script>

<template>
  <UiProductCard
    :name="product.name"
    :description="product.description ?? undefined"
    :price-cents="cents ?? undefined"
    :from="from"
    :photo-url="product.photoUrl ?? undefined"
    :photo-tone="photoTone"
    :unavailable="orderable ? undefined : 'Esgotado hoje'"
    :layout="layout"
    @select="$emit('open', product.id)"
  />
</template>
