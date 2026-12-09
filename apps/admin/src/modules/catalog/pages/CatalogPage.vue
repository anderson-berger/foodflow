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
      <FfTabs :tabs="TABS" label="Seções do cardápio" />
    </div>
    <!-- A chave recria a tela ao trocar de aba; a moldura continua. -->
    <router-view :key="$route.path" />
  </div>
</template>

<style scoped>
.catalog-frame {
  max-width: 1120px;
  padding: 40px 40px 0;
  margin: 0 auto;
}

.catalog-frame :deep(.page-header) {
  margin-bottom: 16px;
}

@media (max-width: 599px) {
  .catalog-frame {
    padding: 20px 16px 0;
  }
}
</style>
