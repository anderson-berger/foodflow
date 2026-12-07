<script setup lang="ts">
// Um sabor no cardápio: o card do Balcão que leva ao montador já com ele escolhido
// (spec 001, 001c, item 1; spec 003, 7.1).
import type { PublicPizzaCatalog } from '@foodflow/contracts';
import { computed } from 'vue';
import { fromPriceCents, tierBadge } from '@foodflow/store-core';
import UiProductCard from '../../../ui/UiProductCard.vue';
import { flavorColor } from '../colors';
import PizzaDrawing from './PizzaDrawing.vue';

const props = defineProps<{
  catalog: PublicPizzaCatalog;
  flavor: PublicPizzaCatalog['flavors'][number];
  layout?: 'row' | 'column' | undefined;
}>();

// A cor de reserva depende da posição em catalog.flavors.
const color = computed(() =>
  flavorColor(props.flavor, props.catalog.flavors.indexOf(props.flavor)),
);
const price = computed(() => fromPriceCents(props.catalog, props.flavor));
const badge = computed(() => tierBadge(props.catalog, props.flavor));
</script>

<template>
  <UiProductCard
    :name="flavor.name"
    :description="flavor.description ?? undefined"
    :price-cents="price ?? undefined"
    from
    :photo-url="flavor.photoUrl ?? undefined"
    photo-tone="pizza"
    :badge="badge ? { kind: 'popular', text: badge } : undefined"
    :unavailable="flavor.soldOut ? 'Esgotado hoje' : undefined"
    :to="{ path: '/montar', query: { sabor: flavor.id } }"
    :layout="layout"
  >
    <template #media>
      <!-- O nome já está no card: o desenho é só enfeite. -->
      <span class="flavor-card__drawing" aria-hidden="true">
        <PizzaDrawing :slices="[{ color }]" :label="flavor.name" />
      </span>
    </template>
  </UiProductCard>
</template>

<style scoped>
.flavor-card__drawing {
  display: block;
  width: 72px;
}
</style>
