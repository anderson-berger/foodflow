<script setup lang="ts">
import {
  symRoundedAdd,
  symRoundedCheck,
  symRoundedRemove,
} from '@quasar/extras/material-symbols-rounded';
// Os sabores em Salgadas e Doces, com o contador por sabor (spec 001, 001c, item 3).
import type { PizzaCategory, PublicPizzaCatalog } from '@foodflow/contracts';
import { computed, shallowRef } from 'vue';
import UiBadge from '../../../ui/UiBadge.vue';
import UiIconButton from '../../../ui/UiIconButton.vue';
import UiPrice from '../../../ui/UiPrice.vue';
import { flavorColor } from '../colors';
import { tierBadge, type PizzaBuilder } from '@foodflow/store-core';
import PizzaDrawing from './PizzaDrawing.vue';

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

/** Setas esquerda e direita levam o foco para a outra categoria, se ela puder ser usada. */
const list = shallowRef<HTMLElement | null>(null);
function onKeydown(event: KeyboardEvent) {
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
  const tabs = [...(list.value?.querySelectorAll<HTMLButtonElement>('[role="tab"]') ?? [])];
  const index = tabs.indexOf(document.activeElement as HTMLButtonElement);
  if (index < 0) return;
  const next = tabs[event.key === 'ArrowRight' ? index + 1 : index - 1];
  if (next && !next.disabled) {
    event.preventDefault();
    next.focus();
  }
}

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
        photoUrl: flavor.photoUrl,
        color: flavorColor(flavor, index),
        badge: tierBadge(props.catalog, flavor),
        priceCents: price ? price.priceCents : null,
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

    <div ref="list" class="categories" role="tablist" aria-label="Categorias" @keydown="onKeydown">
      <button
        type="button"
        role="tab"
        class="categories__tab"
        :aria-selected="tab === 'savory'"
        :disabled="builder.lockedCategory.value === 'savory'"
        @click="chosenTab = 'savory'"
      >
        Salgadas
      </button>
      <button
        v-if="hasSweet"
        type="button"
        role="tab"
        class="categories__tab"
        :aria-selected="tab === 'sweet'"
        :disabled="builder.lockedCategory.value === 'sweet'"
        @click="chosenTab = 'sweet'"
      >
        Doces
      </button>
    </div>
    <p v-if="hasSweet && builder.lockedCategory.value" class="locked">
      Esta pizzaria não mistura salgadas e doces na mesma pizza.
    </p>

    <ul class="flavors">
      <li v-for="row in rows" :key="row.id" class="flavor">
        <img
          v-if="row.photoUrl"
          class="flavor__photo"
          :src="row.photoUrl"
          alt=""
          width="48"
          height="48"
          loading="lazy"
        />
        <PizzaDrawing
          v-else
          class="flavor__drawing"
          :slices="[{ color: row.color }]"
          :label="row.name"
          aria-hidden="true"
        />
        <div class="flavor__text">
          <div class="flavor__heading">
            <h3 class="flavor__name">{{ row.name }}</h3>
            <UiBadge v-if="row.badge" kind="popular">{{ row.badge }}</UiBadge>
            <UiBadge v-if="row.soldOut" kind="soldout">Esgotado hoje</UiBadge>
          </div>
          <p v-if="row.description" class="flavor__description">{{ row.description }}</p>
          <UiPrice v-if="row.priceCents !== null" :cents="row.priceCents" />
        </div>
        <div class="flavor__actions">
          <UiIconButton
            v-if="builder.maxFlavors.value === 1"
            :variant="row.count > 0 ? 'primary' : 'plain'"
            :icon="symRoundedCheck"
            :label="`Escolher ${row.name}`"
            :aria-pressed="row.count > 0"
            :disabled="row.soldOut"
            @click="builder.addFlavor(row.id)"
          />
          <template v-else>
            <template v-if="row.count > 0">
              <UiIconButton
                :icon="symRoundedRemove"
                :label="`Tirar ${row.name}`"
                @click="builder.removeFlavor(row.id)"
              />
              <span class="flavor__count">{{ row.count }}</span>
            </template>
            <UiIconButton
              variant="primary"
              :icon="symRoundedAdd"
              :label="`Adicionar ${row.name}`"
              :disabled="builder.isFull.value || row.soldOut"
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
  color: var(--ff-ink-2);
  font-size: 14px;
  line-height: 20px;
}

.rule--count {
  font-weight: 700;
}

.categories {
  display: flex;
  box-sizing: border-box;
  gap: var(--ff-space-1);
  height: 48px;
  margin-top: var(--ff-space-3);
  padding: var(--ff-space-1);
  border-radius: var(--ff-radius-md);
  background: var(--ff-surface-sunken);
}

.categories__tab {
  flex: 1 1 0;
  min-width: 44px;
  padding: 0 var(--ff-space-3);
  border: 0;
  border-radius: calc(var(--ff-radius-md) - 4px);
  background: transparent;
  color: var(--ff-ink);
  font: inherit;
  cursor: pointer;
}

.categories__tab[aria-selected='true'] {
  background: var(--ff-surface);
  box-shadow: var(--ff-shadow-sm);
  font-weight: 700;
}

.categories__tab:disabled {
  color: var(--ff-ink-2);
  cursor: not-allowed;
}

.categories__tab:focus-visible {
  outline: 3px solid var(--ff-ink);
  outline-offset: 2px;
}

.locked {
  margin: var(--ff-space-2) 0 0;
  color: var(--ff-ink-2);
  font-size: 14px;
  line-height: 20px;
}

.flavors {
  margin: var(--ff-space-3) 0 0;
  padding: 0;
  list-style: none;
}

.flavor {
  display: flex;
  align-items: center;
  gap: var(--ff-space-3);
  margin-bottom: var(--ff-space-2);
  padding: var(--ff-space-3);
  border: 1px solid var(--ff-line);
  border-radius: var(--ff-radius-md);
  background: var(--ff-surface);
}

.flavor__photo,
.flavor__drawing {
  flex: 0 0 auto;
  width: 48px;
  height: 48px;
  border-radius: 50%;
}

.flavor__photo {
  object-fit: cover;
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
  gap: var(--ff-space-2);
}

.flavor__name {
  margin: 0;
  font-size: 16px;
  font-weight: 700;
  line-height: 24px;
}

.flavor__description {
  overflow: hidden;
  margin: 0;
  color: var(--ff-ink-2);
  font-size: 14px;
  line-height: 20px;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.flavor__actions {
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  gap: var(--ff-space-2);
}

.flavor__count {
  min-width: 1ch;
  font-weight: 700;
  text-align: center;
}
</style>
