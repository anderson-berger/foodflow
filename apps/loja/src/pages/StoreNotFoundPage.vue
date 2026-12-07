<script setup lang="ts">
import { symRoundedStorefront } from '@quasar/extras/material-symbols-rounded';
import UiEmpty from '../ui/UiEmpty.vue';
</script>

<template>
  <q-page class="not-found">
    <UiEmpty
      :level="1"
      :icon="symRoundedStorefront"
      title="Loja não encontrada"
      text="Confira o endereço digitado."
    />
  </q-page>
</template>

<style scoped>
.not-found {
  box-sizing: border-box;
  max-width: 480px;
  margin: 0 auto;
  padding: var(--ff-space-7) var(--ff-space-4) 0;
}
</style>
