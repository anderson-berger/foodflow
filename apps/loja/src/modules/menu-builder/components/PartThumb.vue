<script setup lang="ts">
// A miniatura de um produto do montador: a foto, ou a inicial no fundo de reserva (decisão 182).
import { computed } from 'vue';

const props = defineProps<{ name: string; photoUrl: string | null; size: number }>();

const initial = computed(() => props.name.trim().charAt(0).toUpperCase());
</script>

<template>
  <img
    v-if="photoUrl"
    class="thumb thumb--photo"
    :src="photoUrl"
    alt=""
    :width="size"
    :height="size"
    loading="lazy"
  />
  <!-- A inicial vem do CSS: assim ela não entra no texto da linha. -->
  <span v-else class="thumb thumb--initial" :data-initial="initial" aria-hidden="true" />
</template>

<style scoped>
.thumb {
  flex: 0 0 auto;
  box-sizing: border-box;
  width: calc(v-bind(size) * 1px);
  height: calc(v-bind(size) * 1px);
  border-radius: 50%;
}

.thumb--photo {
  object-fit: cover;
}

.thumb--initial::before {
  content: attr(data-initial);
}

.thumb--initial {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: var(--ff-photo-pizza);
  color: var(--ff-ink-2);
  font-family: var(--ff-font-display);
  font-size: calc(v-bind(size) * 0.4px);
  font-weight: 700;
}
</style>
