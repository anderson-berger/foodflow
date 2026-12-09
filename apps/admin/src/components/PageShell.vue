<script setup lang="ts">
// Largura máxima e respiro de toda tela do admin. `narrow` serve aos formulários.
// `full` solta a largura, para o painel de pedidos (a tela do balcão).
defineProps<{ narrow?: boolean; full?: boolean }>();
</script>

<template>
  <q-page class="page-shell">
    <div
      class="page-shell__content"
      :class="{ 'page-shell__content--narrow': narrow, 'page-shell__content--full': full }"
    >
      <slot />
    </div>
  </q-page>
</template>

<style scoped>
.page-shell {
  padding: 40px 40px 32px;
}

.page-shell__content {
  max-width: 1120px;
  margin: 0 auto;
}

.page-shell__content--narrow {
  max-width: 800px;
}

.page-shell__content--full {
  max-width: none;
}

@media (max-width: 599px) {
  .page-shell {
    padding: 20px 16px 16px;
  }
}
</style>
