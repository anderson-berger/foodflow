<script setup lang="ts">
// O topo do montador: o desenho e o que está escolhido (spec 001, 001c, item 2; spec 003, 7.1).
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
    <div class="summary__photo">
      <PizzaDrawing
        class="summary__drawing"
        :slices="slices"
        :label="quote?.summary ?? 'Pizza sem sabores'"
      />
    </div>
    <div class="summary__text">
      <!-- É um p com o visual do H3: um h3 aqui se misturaria com os nomes dos sabores. -->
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
  gap: var(--ff-space-4);
  padding: var(--ff-space-4);
  border-bottom: 1px solid var(--ff-line);
  background: var(--ff-surface);
}

.summary__photo {
  flex: 0 0 auto;
  box-sizing: border-box;
  width: 160px;
  padding: var(--ff-space-2);
  border-radius: 50%;
  background: var(--ff-photo-pizza);
}

.summary__drawing {
  width: 100%;
}

.summary__text {
  /* Sem isto, um nome comprido alargaria a página em telas estreitas. */
  min-width: 0;
  overflow-wrap: anywhere;
}

.summary__size {
  margin: 0;
  font-family: var(--ff-font-display);
  font-size: 20px;
  font-weight: 700;
  line-height: 24px;
}

.summary__extras {
  margin: 0;
  color: var(--ff-ink-2);
  font-size: 14px;
  line-height: 20px;
}

.summary__flavors {
  margin: var(--ff-space-1) 0;
  padding: 0;
  list-style: none;
}

.summary__flavor {
  display: flex;
  align-items: baseline;
  gap: var(--ff-space-2);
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
  font-size: 14px;
}

@media (min-width: 1024px) {
  .summary {
    flex-direction: column;
    align-items: stretch;
    border: 1px solid var(--ff-line);
    border-radius: var(--ff-radius-lg);
  }

  .summary__photo {
    align-self: center;
    width: 240px;
  }
}
</style>
