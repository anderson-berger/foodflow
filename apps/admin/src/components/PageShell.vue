<script setup lang="ts">
// A coluna de toda tela do admin: à esquerda, com o respiro de `--ff-col-pad`
// (app.css), ocupando a largura que sobra do menu (decisão 161).
// `narrow` limita os formulários a 800 px.
defineProps<{ narrow?: boolean }>();
</script>

<template>
  <q-page class="page-shell">
    <div class="page-shell__content" :class="{ 'page-shell__content--narrow': narrow }">
      <slot />
    </div>
  </q-page>
</template>

<style scoped>
.page-shell {
  padding: 32px var(--ff-col-pad);
}

.page-shell__content--narrow {
  max-width: 800px;
}
</style>
