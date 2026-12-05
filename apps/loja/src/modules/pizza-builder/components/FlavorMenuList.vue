<script setup lang="ts">
// Os sabores em Pizzas e Pizzas doces; cada um abre o montador já escolhido
// (spec 001, 001c, item 1).
import type { PizzaCategory, PublicPizzaCatalog } from '@foodflow/contracts';
import { computed } from 'vue';
import { RouterLink } from 'vue-router';
import SoldOutBadge from '../../../components/SoldOutBadge.vue';
import { flavorColor } from '../colors';
import { formatCents, fromPriceCents, tierBadge } from '@foodflow/store-core';

const props = defineProps<{ catalog: PublicPizzaCatalog }>();

const TITLES: [PizzaCategory, string][] = [
  ['savory', 'Pizzas'],
  ['sweet', 'Pizzas doces'],
];

const sections = computed(() => {
  // A cor de reserva depende da posição em catalog.flavors, antes de separar por categoria.
  const rows = props.catalog.flavors.map((flavor, index) => {
    const fromCents = fromPriceCents(props.catalog, flavor);
    return {
      id: flavor.id,
      category: flavor.category,
      name: flavor.name,
      description: flavor.description,
      soldOut: flavor.soldOut,
      photoUrl: flavor.photoUrl,
      color: flavorColor(flavor, index),
      badge: tierBadge(props.catalog, flavor),
      price: fromCents === null ? null : `a partir de ${formatCents(fromCents)}`,
    };
  });
  return TITLES.map(([category, title]) => ({
    category,
    title,
    flavors: rows.filter((row) => row.category === category),
  })).filter((section) => section.flavors.length > 0);
});
</script>

<template>
  <section v-for="section in sections" :key="section.category" class="menu">
    <h2 class="menu__title">{{ section.title }}</h2>
    <ul class="menu__list">
      <li v-for="flavor in section.flavors" :key="flavor.id">
        <component
          :is="flavor.soldOut ? 'div' : RouterLink"
          class="flavor"
          v-bind="
            flavor.soldOut
              ? { 'aria-disabled': 'true' }
              : { to: { path: '/montar', query: { sabor: flavor.id } } }
          "
        >
          <img
            v-if="flavor.photoUrl"
            class="flavor__photo"
            :src="flavor.photoUrl"
            alt=""
            width="56"
            height="56"
            loading="lazy"
          />
          <span v-else class="flavor__dot" :style="{ background: flavor.color }" />
          <span class="flavor__text">
            <span class="flavor__heading">
              <h3 class="flavor__name">{{ flavor.name }}</h3>
              <span v-if="flavor.badge" class="flavor__badge">{{ flavor.badge }}</span>
              <SoldOutBadge v-if="flavor.soldOut" />
            </span>
            <span v-if="flavor.description" class="flavor__description">
              {{ flavor.description }}
            </span>
            <span v-if="flavor.price" class="flavor__price">{{ flavor.price }}</span>
          </span>
        </component>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.menu__title {
  margin: 24px 0 12px;
  font-size: 1.25rem;
  font-weight: 700;
  line-height: 1.4;
}

.menu__list {
  margin: 0;
  padding: 0;
  list-style: none;
}

.flavor {
  display: flex;
  gap: 12px;
  margin-bottom: 12px;
  padding: 16px;
  border: 1px solid var(--ff-color-border);
  border-radius: 12px;
  background: var(--ff-color-surface);
  color: inherit;
  text-decoration: none;
}

.flavor[aria-disabled='true'] {
  opacity: 0.7;
}

.flavor__dot {
  flex: 0 0 auto;
  width: 16px;
  height: 16px;
  margin-top: 4px;
  border-radius: 50%;
}

.flavor__photo {
  flex: 0 0 auto;
  width: 56px;
  height: 56px;
  border-radius: 50%;
  object-fit: cover;
}

.flavor__text {
  display: flex;
  flex-direction: column;
  gap: 4px;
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
  color: var(--ff-color-text-muted);
}

.flavor__price {
  font-weight: 500;
}
</style>
