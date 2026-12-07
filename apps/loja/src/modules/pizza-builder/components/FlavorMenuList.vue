<script setup lang="ts">
// Os sabores em Pizzas e Pizzas doces; cada um abre o montador já escolhido
// (spec 001, 001c, item 1).
import type { PizzaCategory, PublicPizzaCatalog } from '@foodflow/contracts';
import { useQuasar } from 'quasar';
import { computed } from 'vue';
import FlavorCard from './FlavorCard.vue';

const props = defineProps<{ catalog: PublicPizzaCatalog }>();
const $q = useQuasar();

const TITLES: [PizzaCategory, string][] = [
  ['savory', 'Pizzas'],
  ['sweet', 'Pizzas doces'],
];

const sections = computed(() =>
  TITLES.map(([category, title]) => ({
    category,
    title,
    flavors: props.catalog.flavors.filter((flavor) => flavor.category === category),
  })).filter((section) => section.flavors.length > 0),
);
</script>

<template>
  <section
    v-for="section in sections"
    :key="section.category"
    :aria-labelledby="`pizza-${section.category}-title`"
  >
    <h2 :id="`pizza-${section.category}-title`" class="menu__title" tabindex="-1">
      {{ section.title }}
    </h2>
    <ul class="menu__list">
      <li v-for="flavor in section.flavors" :key="flavor.id">
        <FlavorCard
          :catalog="catalog"
          :flavor="flavor"
          :layout="$q.screen.gt.sm ? 'column' : 'row'"
        />
      </li>
    </ul>
  </section>
</template>

<style scoped>
.menu__title {
  /* As abas ficam fixas no topo: o título não pode parar embaixo delas. */
  scroll-margin-top: 64px;
  margin: var(--ff-space-6) 0 var(--ff-space-3);
  color: var(--ff-ink);
  font-family: var(--ff-font-display);
  font-size: 24px;
  font-weight: 700;
  line-height: 28px;
}
.menu__title:focus {
  outline: none;
}
.menu__list {
  display: flex;
  flex-direction: column;
  gap: var(--ff-space-3);
  margin: 0;
  padding: 0;
  list-style: none;
}
@media (min-width: 1024px) {
  .menu__list {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: var(--ff-space-4);
  }
}
</style>
