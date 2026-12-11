<script setup lang="ts">
// Veio de modules/pizza-builder/components/PizzaDrawing.vue (cardápio antigo, removido na spec 013).
import { sectorPath } from '../geometry';

defineProps<{ slices: { color: string }[]; label: string }>();

const CENTER = 50;
const FILLING_RADIUS = 43;
</script>

<template>
  <svg class="pizza" viewBox="0 0 100 100" role="img" :aria-label="label">
    <circle class="pizza__crust" :cx="CENTER" :cy="CENTER" :r="CENTER" />
    <circle class="pizza__empty" :cx="CENTER" :cy="CENTER" :r="FILLING_RADIUS" />
    <!-- A cor vem do dado: em style, onde var() sempre vale. -->
    <path
      v-for="(slice, index) in slices"
      :key="index"
      class="pizza__slice"
      :d="sectorPath(index, slices.length, FILLING_RADIUS, CENTER)"
      :style="{ fill: slice.color }"
    />
  </svg>
</template>

<style scoped>
.pizza {
  display: block;
  width: 100%;
  height: auto;
}

.pizza__crust {
  fill: var(--ff-crust);
}

.pizza__empty {
  fill: var(--ff-surface);
}

.pizza__slice {
  stroke: var(--ff-surface);
  stroke-width: 1.5;
  stroke-linejoin: round;
}
</style>
