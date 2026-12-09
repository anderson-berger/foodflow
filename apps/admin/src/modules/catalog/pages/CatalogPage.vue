<script setup lang="ts">
// Cardápio: abas por rota; cada aba é uma das telas do catálogo.
</script>

<template>
  <div>
    <q-tabs
      align="left"
      no-caps
      active-color="primary"
      indicator-color="primary"
      class="catalog-tabs"
    >
      <q-route-tab to="/cardapio/pizzas" label="Pizzas" />
      <q-route-tab to="/cardapio/produtos" label="Produtos" />
      <q-route-tab to="/cardapio/disponibilidade" label="Disponibilidade hoje" />
    </q-tabs>
    <!-- A chave recria a tela ao trocar de aba; o conjunto de abas continua. -->
    <router-view :key="$route.path" />
  </div>
</template>

<style scoped>
.catalog-tabs {
  background: var(--ff-surface);
  border-bottom: 1px solid var(--ff-border);
}
</style>
