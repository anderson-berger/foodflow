<script setup lang="ts">
import { symRoundedChevronRight } from '@quasar/extras/material-symbols-rounded';
import { QIcon } from 'quasar';
// A chamada para o montador (spec 001, 001c, item 1; spec 003, 7.1).
defineProps<{ maxFlavors: number }>();
</script>

<template>
  <router-link class="banner" to="/montar">
    <span class="banner__text">
      <!-- Título visual, não h2: o banner não é uma seção do cardápio. -->
      <span class="banner__title">Monte sua pizza</span>
      <span>
        Até {{ maxFlavors }} {{ maxFlavors === 1 ? 'sabor' : 'sabores' }}, borda e adicionais. Você
        vê a pizza enquanto monta.
      </span>
    </span>
    <QIcon :name="symRoundedChevronRight" size="32px" aria-hidden="true" />
  </router-link>
</template>

<style scoped>
.banner {
  display: flex;
  align-items: center;
  gap: var(--ff-space-3);
  margin-top: var(--ff-space-5);
  padding: var(--ff-space-4) 20px;
  border-radius: var(--ff-radius-lg);
  background: var(--ff-primary);
  color: var(--ff-on-primary);
  text-decoration: none;
  transition: background-color var(--ff-duration-state);
}
.banner:hover {
  background: var(--ff-primary-hover);
}
.banner__text {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: var(--ff-space-1);
}
.banner__title {
  font-family: var(--ff-font-display);
  font-size: 24px;
  font-weight: 700;
  line-height: 28px;
}
</style>
