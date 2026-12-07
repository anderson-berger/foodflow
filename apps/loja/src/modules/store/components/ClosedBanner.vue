<script setup lang="ts">
// Loja fechada: o pedido continua sendo montado (spec 005, seção 11; spec 003, 7.1).
import UiAlert from '../../../ui/UiAlert.vue';
</script>

<template>
  <UiAlert kind="info" class="closed-banner">
    Estamos fechados. Você pode montar seu pedido e finalizar quando abrirmos.
  </UiAlert>
</template>

<style scoped>
.closed-banner {
  margin-top: var(--ff-space-4);
}
</style>
