<script setup lang="ts">
// Um grupo de opções do passo 2 (spec 001, 001c, item 4). As regras são do toggleOption.
import type { PublicPizzaCatalog } from '@foodflow/contracts';
import { QCheckbox, QRadio } from 'quasar';
import { computed } from 'vue';
import { formatCents, type PizzaBuilder } from '@foodflow/store-core';
import SoldOutBadge from '../../../components/SoldOutBadge.vue';
import FractionChooser from './FractionChooser.vue';

const props = defineProps<{
  group: PublicPizzaCatalog['optionGroups'][number];
  builder: PizzaBuilder;
  flavorNames: string[];
}>();

const single = computed(() => props.group.maxSelect === 1);

const hint = computed(() => {
  const { minSelect, maxSelect } = props.group;
  if (minSelect === 0) return `Opcional, até ${maxSelect}`;
  return maxSelect === 1 ? 'Escolha 1' : `Até ${maxSelect}`;
});

const chosenIds = computed(() =>
  props.group.items.map((item) => item.id).filter((id) => props.builder.options.value.has(id)),
);

const isFull = computed(() => chosenIds.value.length >= props.group.maxSelect);

const rows = computed(() =>
  props.group.items.map((item) => {
    const cents = item.prices.find((p) => p.sizeId === props.builder.sizeId.value)?.priceCents;
    return {
      id: item.id,
      name: item.name,
      soldOut: item.soldOut,
      price: cents ? `+ ${formatCents(cents)}` : null,
      chosen: props.builder.options.value.has(item.id),
      positions: props.builder.options.value.get(item.id) ?? null,
    };
  }),
);

/** O "Nenhuma" de um grupo opcional de escolha única: um rádio não se desmarca sozinho. */
function clear() {
  chosenIds.value.forEach((id) => props.builder.toggleOption(id));
}
</script>

<template>
  <section class="group">
    <h2 class="group__title">{{ group.name }}</h2>
    <p class="group__hint">{{ hint }}</p>
    <ul class="group__list">
      <li v-if="single && group.minSelect === 0" class="option">
        <q-radio
          class="option__control"
          :model-value="chosenIds[0] ?? ''"
          val=""
          label="Nenhuma opção"
          @update:model-value="clear"
        />
      </li>
      <li v-for="row in rows" :key="row.id" class="option">
        <component
          :is="single ? QRadio : QCheckbox"
          class="option__control"
          v-bind="
            single
              ? { modelValue: chosenIds[0] ?? '', val: row.id, disable: row.soldOut }
              : { modelValue: row.chosen, disable: row.soldOut || (isFull && !row.chosen) }
          "
          @update:model-value="builder.toggleOption(row.id)"
        >
          <span class="option__name">{{ row.name }}</span>
          {{ ' ' }}
          <span v-if="row.price" class="option__price">{{ row.price }}</span>
          <SoldOutBadge v-if="row.soldOut" />
        </component>
        <FractionChooser
          v-if="row.chosen && group.allowPerFraction && flavorNames.length > 1"
          :option-name="row.name"
          :flavor-names="flavorNames"
          :positions="row.positions"
          @change="builder.setOptionFractions(row.id, $event)"
        />
      </li>
    </ul>
  </section>
</template>

<style scoped>
.group {
  margin-bottom: 24px;
}

.group__title {
  margin: 0;
  font-size: 1.15rem;
  font-weight: 700;
  line-height: 1.4;
}

.group__hint {
  margin: 0 0 8px;
  color: var(--ff-color-text-muted);
}

.group__list {
  margin: 0;
  padding: 0;
  list-style: none;
}

.option {
  margin-bottom: 8px;
  padding: 4px 8px;
  border: 1px solid var(--ff-color-border);
  border-radius: 12px;
  background: var(--ff-color-surface);
  overflow-wrap: anywhere;
}

.option__control {
  display: flex;
}

/* O rótulo ocupa a linha toda, com o preço no fim. */
.option__control :deep(.q-radio__label),
.option__control :deep(.q-checkbox__label) {
  display: flex;
  flex: 1;
  justify-content: space-between;
  gap: 12px;
  min-width: 0;
}

.option__price {
  flex: 0 0 auto;
  font-weight: 500;
}
</style>
