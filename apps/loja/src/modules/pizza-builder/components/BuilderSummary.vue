<script setup lang="ts">
// O topo do montador: o desenho e o que está escolhido (spec 001, 001c, item 2).
import type { PublicPizzaCatalog } from '@foodflow/contracts';
import { flavorShares } from '@foodflow/pizza-pricing';
import { computed } from 'vue';
import { flavorColor } from '../colors';
import type { PizzaBuilder } from '@foodflow/store-core';
import PizzaDrawing from './PizzaDrawing.vue';

const props = defineProps<{ catalog: PublicPizzaCatalog; builder: PizzaBuilder }>();

/** Sem um pedido válido, o resumo mostra só o desenho vazio e o tamanho. */
const quote = computed(() => {
  const result = props.builder.result.value;
  return result.ok ? result.quote : null;
});

const sizeText = computed(() => {
  const size = props.builder.size.value;
  if (!size) return '';
  const diameter = size.diameterCm === null ? [] : [`${size.diameterCm} cm`];
  const slices = size.slices === 1 ? '1 fatia' : `${size.slices} fatias`;
  return [size.name, ...diameter, slices].join(' · ');
});

function colorOf(flavorId: string): string {
  const index = props.catalog.flavors.findIndex((flavor) => flavor.id === flavorId);
  // O sabor de um quote válido está sempre no cardápio.
  return flavorColor(props.catalog.flavors[index]!, index);
}

const slices = computed(() =>
  (quote.value?.fractions ?? []).map((fraction) => ({ color: colorOf(fraction.flavorId) })),
);

const shares = computed(() => flavorShares(quote.value?.fractions ?? []));

const extras = computed(() =>
  (quote.value?.options ?? [])
    .filter((option) => option.priceCents > 0)
    .map((option) => option.name)
    .join(' · '),
);
</script>

<template>
  <section class="summary">
    <PizzaDrawing
      class="summary__drawing"
      :slices="slices"
      :label="quote?.summary ?? 'Pizza sem sabores'"
    />
    <div class="summary__text">
      <p class="summary__size">{{ sizeText }}</p>
      <ul v-if="shares.length > 0" class="summary__flavors">
        <li v-for="item in shares" :key="item.flavorId" class="summary__flavor">
          <span class="summary__dot" :style="{ background: colorOf(item.flavorId) }" />
          <span class="summary__share">{{ item.share }}</span>
          {{ ' ' }}
          <span class="summary__name">{{ item.flavorName }}</span>
        </li>
      </ul>
      <p v-if="extras" class="summary__extras">+ {{ extras }}</p>
    </div>
  </section>
</template>

<style scoped>
.summary {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 16px;
  border-bottom: 1px solid var(--ff-color-border);
  background: var(--ff-color-surface);
}

.summary__drawing {
  flex: 0 0 auto;
  width: 112px;
}

.summary__text {
  /* Sem isto, um nome comprido alargaria a página em telas estreitas. */
  min-width: 0;
  overflow-wrap: anywhere;
}

.summary__size,
.summary__extras {
  margin: 0;
  color: var(--ff-color-text-muted);
}

.summary__flavors {
  margin: 4px 0;
  padding: 0;
  list-style: none;
}

.summary__flavor {
  display: flex;
  align-items: baseline;
  gap: 8px;
  font-weight: 500;
}

.summary__dot {
  flex: 0 0 auto;
  width: 10px;
  height: 10px;
  border-radius: 50%;
}

.summary__share {
  flex: 0 0 auto;
  min-width: 2.5em;
  font-size: 0.85rem;
}
</style>
