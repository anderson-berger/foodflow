<script setup lang="ts">
// Um grupo de opções do cardápio novo (spec 013, 4.5 e 9): serve ao montador, à página do
// produto de grade e à do produto sem grade. As regras são dos montadores do store-core.
import { computed } from 'vue';
import { formatCents, type MenuGroup } from '@foodflow/store-core';
import UiChoice from '../../../ui/UiChoice.vue';

const props = defineProps<{
  group: MenuGroup;
  /** Os ids das opções ligadas. */
  chosen: ReadonlySet<string>;
  /** O acréscimo da opção na escolha atual (no tamanho ou na variação); 0 não mostra preço. */
  priceOf: (item: MenuGroup['items'][number]) => number;
}>();
const emit = defineEmits<{ toggle: [itemId: string] }>();

const single = computed(() => props.group.maxSelect === 1);

const hint = computed(() => {
  const { minSelect, maxSelect } = props.group;
  if (minSelect === 0) return maxSelect > 1 ? `Opcional, escolha até ${maxSelect}` : 'Opcional';
  return maxSelect === 1 ? 'Escolha 1' : `Escolha até ${maxSelect}`;
});

const chosenIds = computed(() =>
  props.group.items.map((item) => item.id).filter((id) => props.chosen.has(id)),
);
const isFull = computed(() => chosenIds.value.length >= props.group.maxSelect);

const priceProps = (cents: number) => (cents > 0 ? { price: `+ ${formatCents(cents)}` } : {});

/** O "Nenhuma opção" de um grupo opcional de escolha única: um rádio não se desmarca sozinho. */
function clear() {
  chosenIds.value.forEach((id) => emit('toggle', id));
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
      <li v-for="item in group.items" :key="item.id">
        <UiChoice
          :type="single ? 'radio' : 'checkbox'"
          :name="group.id"
          :label="item.name"
          v-bind="priceProps(priceOf(item))"
          :checked="chosen.has(item.id)"
          :sold-out="item.soldOut"
          :limit-reached="!single && isFull"
          @change="emit('toggle', item.id)"
        />
        <slot name="after" :item="item" :chosen="chosen.has(item.id)" />
      </li>
    </ul>
  </fieldset>
</template>

<style scoped>
.group {
  min-width: 0;
  margin: var(--ff-space-5) 0 0;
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
  font-size: 14px;
  line-height: 20px;
}

.group__list {
  display: grid;
  gap: var(--ff-space-2);
  margin: 0;
  padding: 0;
  list-style: none;
}
</style>
