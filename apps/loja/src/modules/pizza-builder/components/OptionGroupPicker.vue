<script setup lang="ts">
// Um grupo de opções do passo 2 (spec 001, 001c, item 4). As regras são do toggleOption.
import type { PublicPizzaCatalog } from '@foodflow/contracts';
import { computed } from 'vue';
import { formatCents, type PizzaBuilder } from '@foodflow/store-core';
import UiChoice from '../../../ui/UiChoice.vue';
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
  <fieldset class="group">
    <legend class="group__title">{{ group.name }}</legend>
    <p class="group__hint">{{ hint }}</p>
    <ul class="group__list">
      <li v-if="single && group.minSelect === 0">
        <UiChoice
          type="radio"
          :name="group.id"
          label="Nenhuma opção"
          :checked="chosenIds.length === 0"
          @change="clear"
        />
      </li>
      <li v-for="row in rows" :key="row.id">
        <UiChoice
          :type="single ? 'radio' : 'checkbox'"
          :name="group.id"
          :label="row.name"
          v-bind="row.price ? { price: row.price } : {}"
          :checked="row.chosen"
          :sold-out="row.soldOut"
          :limit-reached="!single && isFull"
          @change="builder.toggleOption(row.id)"
        />
        <FractionChooser
          v-if="row.chosen && group.allowPerFraction && flavorNames.length > 1"
          :option-name="row.name"
          :flavor-names="flavorNames"
          :positions="row.positions"
          @change="builder.setOptionFractions(row.id, $event)"
        />
      </li>
    </ul>
  </fieldset>
</template>

<style scoped>
.group {
  min-width: 0;
  margin: 0 0 var(--ff-space-6);
  padding: 0;
  border: 0;
}

.group__title {
  padding: 0;
  font-size: 20px;
  font-weight: 700;
  line-height: 28px;
}

.group__hint {
  margin: 0 0 var(--ff-space-2);
  color: var(--ff-ink-2);
}

.group__list {
  display: grid;
  gap: var(--ff-space-2);
  margin: 0;
  padding: 0;
  list-style: none;
}
</style>
