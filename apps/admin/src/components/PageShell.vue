<script setup lang="ts">
// A coluna de toda tela do admin: à esquerda, com a largura e o respiro de
// `--ff-col-max` e `--ff-col-pad` (app.css), que a moldura do Cardápio também usa.
// `narrow` serve aos formulários. `full` solta a largura, para o painel de pedidos.
// `framed`: a tela vive sob uma moldura com título, que já pagou o respiro de cima.
defineProps<{ narrow?: boolean; full?: boolean; framed?: boolean }>();
</script>

<template>
  <q-page class="page-shell" :class="{ 'page-shell--framed': framed }">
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
  padding: 32px var(--ff-col-pad);
}

.page-shell--framed {
  padding-top: 8px;
}

.page-shell__content {
  max-width: var(--ff-col-max);
}

.page-shell__content--narrow {
  max-width: 800px;
}

.page-shell__content--full {
  max-width: none;
}
</style>
