<script setup lang="ts">
// O topo do montador: o tamanho e as partes escolhidas, com a foto de cada uma (spec 013,
// seção 9). Sem o desenho em fatias (decisão 182).
import type { PublicMenu } from '@foodflow/contracts';
import { partShares, productOf, type SizedBuilder } from '@foodflow/store-core';
import { computed } from 'vue';
import PartThumb from './PartThumb.vue';

const props = defineProps<{ menu: PublicMenu; builder: SizedBuilder }>();

/** Sem um pedido válido, o resumo mostra só o tamanho. */
const quote = computed(() => {
  const result = props.builder.result.value;
  return result.ok ? result.quote : null;
});

const sizeText = computed(() => {
  const size = props.builder.size.value;
  if (!size) return '';
  const diameter = size.diameterCm === null ? [] : [`${size.diameterCm} cm`];
  const slices =
    size.slices === null ? [] : [size.slices === 1 ? '1 fatia' : `${size.slices} fatias`];
  return [size.name, ...diameter, ...slices].join(' · ');
});

const nameOf = (productId: string) => productOf(props.menu, productId)?.product.name ?? '';
const photoOf = (productId: string) => productOf(props.menu, productId)?.product.photoUrl ?? null;

const shares = computed(() =>
  partShares(props.builder.parts.value.map((id) => ({ productId: id, productName: nameOf(id) }))),
);

const extras = computed(() =>
  (quote.value?.options ?? [])
    .filter((option) => option.priceCents > 0)
    .map((option) => option.name)
    .join(' · '),
);
</script>

<template>
  <section class="summary">
    <!-- É um p com o visual do H3: um h3 aqui se misturaria com os nomes dos produtos. -->
    <p class="summary__size">{{ sizeText }}</p>
    <ul v-if="shares.length > 0" class="summary__parts">
      <li v-for="item in shares" :key="item.productId" class="summary__part">
        <PartThumb :name="item.productName" :photo-url="photoOf(item.productId)" :size="40" />
        <span class="summary__share">{{ item.share }}</span>
        {{ ' ' }}
        <span class="summary__name">{{ item.productName }}</span>
      </li>
    </ul>
    <p v-if="extras" class="summary__extras">+ {{ extras }}</p>
  </section>
</template>

<style scoped>
.summary {
  /* Sem isto, um nome comprido alargaria a página em telas estreitas. */
  min-width: 0;
  padding: var(--ff-space-4);
  border-bottom: 1px solid var(--ff-line);
  background: var(--ff-surface);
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

.summary__parts {
  display: flex;
  flex-direction: column;
  gap: var(--ff-space-2);
  margin: var(--ff-space-3) 0 var(--ff-space-2);
  padding: 0;
  list-style: none;
}

.summary__part {
  display: flex;
  align-items: center;
  gap: var(--ff-space-2);
  font-weight: 500;
}

.summary__share {
  flex: 0 0 auto;
  min-width: 2.5em;
  font-size: 14px;
}

@media (min-width: 1024px) {
  .summary {
    border: 1px solid var(--ff-line);
    border-radius: var(--ff-radius-lg);
  }
}
</style>
