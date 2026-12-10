<script setup lang="ts">
// Cardápio: moldura com o título e as abas por rota; cada aba é uma tela do catálogo.
import PageHeader from '../../../components/PageHeader.vue';
import FfTabs, { type FfTab } from '../../../components/ui/FfTabs.vue';

const TABS: FfTab[] = [
  { value: 'pizzas', label: 'Pizzas', to: '/cardapio/pizzas' },
  { value: 'produtos', label: 'Produtos', to: '/cardapio/produtos' },
  { value: 'disponibilidade', label: 'Disponibilidade hoje', to: '/cardapio/disponibilidade' },
];
</script>

<template>
  <div>
    <div class="catalog-frame">
      <PageHeader title="Cardápio" description="Mudanças aparecem na loja na hora." />
      <FfTabs :tabs="TABS" variant="underline" label="Seções do cardápio" />
    </div>
    <!-- A chave recria a tela ao trocar de aba; a moldura continua. -->
    <router-view :key="$route.path" />
  </div>
</template>

<style scoped>
/* A mesma coluna do PageShell (variáveis em app.css). */
.catalog-frame {
  max-width: calc(var(--ff-col-max) + 2 * var(--ff-col-pad));
  padding: 32px var(--ff-col-pad) 0;
}

.catalog-frame :deep(.page-header) {
  margin-bottom: 8px;
}
</style>
