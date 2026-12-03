<template>
  <!-- Loja fechada: o pedido continua sendo montado (spec 005, seção 11). -->
  <p role="status" class="closed-banner">
    Estamos fechados. Você pode montar seu pedido e finalizar quando abrirmos.
  </p>
</template>

<style scoped>
.closed-banner {
  margin: 0;
  padding: 12px 16px;
  background: var(--ff-color-closed-background);
  color: var(--ff-color-closed-text);
}
</style>
