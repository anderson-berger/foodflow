<script setup lang="ts">
import { symRoundedChevronRight } from '@quasar/extras/material-symbols-rounded';
// A chamada para o montador (spec 001, 001c, item 1).
defineProps<{ maxFlavors: number }>();
</script>

<template>
  <router-link class="banner" to="/montar">
    <span class="banner__text">
      <span class="banner__title">Monte sua pizza</span>
      <span>
        Até {{ maxFlavors }} {{ maxFlavors === 1 ? 'sabor' : 'sabores' }}, borda e adicionais. Você
        vê a pizza enquanto monta.
      </span>
    </span>
    <q-icon :name="symRoundedChevronRight" size="2em" aria-hidden="true" />
  </router-link>
</template>

<style scoped>
.banner {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 20px 16px;
  border-radius: 16px;
  background: var(--ff-color-primary);
  color: var(--ff-color-on-primary);
  text-decoration: none;
}

.banner__text {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 4px;
}

.banner__title {
  font-size: 1.25rem;
  font-weight: 700;
}
</style>
