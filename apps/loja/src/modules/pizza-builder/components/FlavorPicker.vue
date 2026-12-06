<script setup lang="ts">
import {
  symRoundedAdd,
  symRoundedCheck,
  symRoundedRemove,
} from '@quasar/extras/material-symbols-rounded';
// Os sabores em Salgadas e Doces, com o contador por sabor (spec 001, 001c, item 3).
import type { PizzaCategory, PublicPizzaCatalog } from '@foodflow/contracts';
import { computed, shallowRef } from 'vue';
import SoldOutBadge from '../../../components/SoldOutBadge.vue';
import { flavorColor } from '../colors';
import { formatCents, tierBadge, type PizzaBuilder } from '@foodflow/store-core';

const props = defineProps<{ catalog: PublicPizzaCatalog; builder: PizzaBuilder }>();

const RULES = {
  highest: 'Mais de um sabor: você paga o preço do sabor mais caro.',
  average: 'Mais de um sabor: você paga a média dos preços.',
};

const hasCategory = (category: PizzaCategory) =>
  props.catalog.flavors.some((flavor) => flavor.category === category);
const hasSweet = computed(() => hasCategory('sweet'));

/** A aba do primeiro sabor escolhido; sem sabor, Salgadas, se houver alguma salgada. */
function initialCategory(): PizzaCategory {
  const firstId = props.builder.fractions.value[0];
  const first = props.catalog.flavors.find((flavor) => flavor.id === firstId);
  return first?.category ?? (hasCategory('savory') ? 'savory' : 'sweet');
}

const chosenTab = shallowRef(initialCategory());
// Um cardápio recarregado pode ficar sem doces: a aba escolhida deixa de existir.
const tab = computed(() => (hasSweet.value ? chosenTab.value : 'savory'));

const rows = computed(() => {
  const sizeId = props.builder.sizeId.value;
  // A cor de reserva depende da posição em catalog.flavors, antes de filtrar a aba.
  return props.catalog.flavors
    .map((flavor, index) => {
      const tier = props.catalog.tiers.find((t) => t.id === flavor.tierId);
      const price = tier?.prices.find((p) => p.sizeId === sizeId);
      return {
        id: flavor.id,
        category: flavor.category,
        name: flavor.name,
        description: flavor.description,
        soldOut: flavor.soldOut,
        color: flavorColor(flavor, index),
        badge: tierBadge(props.catalog, flavor),
        price: price ? formatCents(price.priceCents) : null,
        count: props.builder.countOf(flavor.id),
      };
    })
    .filter((row) => row.category === tab.value);
});
</script>

<template>
  <section>
    <template v-if="builder.maxFlavors.value > 1">
      <p class="rule">
        {{ RULES[catalog.settings.pricingRule] }}
      </p>
      <p class="rule rule--count" aria-live="polite">
        {{ builder.fractions.value.length }} de {{ builder.maxFlavors.value }} escolhidos
      </p>
    </template>

    <q-tabs
      :model-value="tab"
      class="categories"
      align="justify"
      indicator-color="primary"
      no-caps
      @update:model-value="chosenTab = $event"
    >
      <q-tab name="savory" label="Salgadas" :disable="builder.lockedCategory.value === 'savory'" />
      <q-tab
        v-if="hasSweet"
        name="sweet"
        label="Doces"
        :disable="builder.lockedCategory.value === 'sweet'"
      />
    </q-tabs>
    <p v-if="hasSweet && builder.lockedCategory.value" class="locked">
      Esta pizzaria não mistura salgadas e doces na mesma pizza.
    </p>

    <ul class="flavors">
      <li v-for="row in rows" :key="row.id" class="flavor">
        <span class="flavor__dot" :style="{ background: row.color }" />
        <div class="flavor__text">
          <div class="flavor__heading">
            <h3 class="flavor__name">{{ row.name }}</h3>
            <span v-if="row.badge" class="flavor__badge">{{ row.badge }}</span>
            <SoldOutBadge v-if="row.soldOut" />
          </div>
          <p v-if="row.description" class="flavor__description">{{ row.description }}</p>
          <p v-if="row.price" class="flavor__price">{{ row.price }}</p>
        </div>
        <div class="flavor__actions">
          <q-btn
            v-if="builder.maxFlavors.value === 1"
            round
            :outline="row.count === 0"
            unelevated
            color="primary"
            :icon="symRoundedCheck"
            :aria-label="`Escolher ${row.name}`"
            :aria-pressed="row.count > 0"
            :disable="row.soldOut"
            @click="builder.addFlavor(row.id)"
          />
          <template v-else>
            <template v-if="row.count > 0">
              <q-btn
                round
                outline
                color="primary"
                :icon="symRoundedRemove"
                :aria-label="`Tirar ${row.name}`"
                @click="builder.removeFlavor(row.id)"
              />
              <span class="flavor__count">{{ row.count }}</span>
            </template>
            <q-btn
              round
              unelevated
              color="primary"
              :icon="symRoundedAdd"
              :aria-label="`Adicionar ${row.name}`"
              :disable="builder.isFull.value || row.soldOut"
              @click="builder.addFlavor(row.id)"
            />
          </template>
        </div>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.rule {
  margin: 0;
  color: var(--ff-color-text-muted);
}

.rule--count {
  font-weight: 700;
}

.categories {
  margin-top: 12px;
}

.locked {
  margin: 8px 0 0;
  color: var(--ff-color-text-muted);
}

.flavors {
  margin: 12px 0 0;
  padding: 0;
  list-style: none;
}

.flavor {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 8px;
  padding: 12px;
  border: 1px solid var(--ff-color-border);
  border-radius: 12px;
  background: var(--ff-color-surface);
}

.flavor__dot {
  flex: 0 0 auto;
  width: 16px;
  height: 16px;
  border-radius: 50%;
}

.flavor__text {
  flex: 1;
  /* Sem isto, a descrição em uma linha alargaria a página. */
  min-width: 0;
  overflow-wrap: anywhere;
}

.flavor__heading {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.flavor__name {
  margin: 0;
  font-size: 1rem;
  font-weight: 700;
  line-height: 1.5;
}

.flavor__badge {
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--ff-color-badge-background);
  color: var(--ff-color-badge-text);
  font-size: 0.7rem;
  font-weight: 700;
}

.flavor__description {
  overflow: hidden;
  margin: 0;
  color: var(--ff-color-text-muted);
  white-space: nowrap;
  text-overflow: ellipsis;
}

.flavor__price {
  margin: 0;
  font-weight: 500;
}

.flavor__actions {
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  gap: 8px;
}

.flavor__count {
  min-width: 1ch;
  font-weight: 700;
  text-align: center;
}
</style>
