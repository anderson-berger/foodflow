<script setup lang="ts">
import { computed, onMounted } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import AddonsTab from '../tabs/AddonsTab.vue';
import CategoriesTab from '../tabs/CategoriesTab.vue';
import ProductsTab from '../tabs/ProductsTab.vue';
import { TABS, tabFrom, type TabName } from '../tabs';
import { useProductCatalog } from '../useProductCatalog';
import FfButton from '../../../components/ui/FfButton.vue';
import FfNotice from '../../../components/ui/FfNotice.vue';
import FfTabs, { type FfTab } from '../../../components/ui/FfTabs.vue';
import PageHeader from '../../../components/PageHeader.vue';
import PageShell from '../../../components/PageShell.vue';

const state = useProductCatalog();
const { catalog, loading, error, notice, canManage, load } = state;

const route = useRoute();
const router = useRouter();
const tab = computed<TabName>({
  get: () => tabFrom(route.query.aba),
  set: (aba: TabName) => void router.replace({ query: { ...route.query, aba } }),
});

/** Contador em toda aba que é lista. */
const tabs = computed<FfTab[]>(() => {
  const counts: Partial<Record<TabName, number | undefined>> = {
    categorias: catalog.value?.categories.length,
    produtos: catalog.value?.products.length,
    adicionais: catalog.value?.optionGroups.length,
  };
  return TABS.map((entry) => ({
    value: entry.name,
    label: entry.label,
    count: counts[entry.name],
  }));
});

onMounted(load);
</script>

<template>
  <PageShell>
    <PageHeader
      eyebrow="Cardápio"
      title="Produtos"
      description="Mudanças aparecem na loja na hora."
    />
    <FfNotice v-if="notice" tone="attention">{{ notice }}</FfNotice>
    <FfNotice v-if="error" tone="error">
      {{ error }}
      <template #action><FfButton variant="text" label="Recarregar" @click="load" /></template>
    </FfNotice>
    <FfNotice v-if="catalog && !canManage">Somente leitura.</FfNotice>
    <q-spinner v-if="loading" size="2em" aria-label="Carregando" />

    <!-- Só some se a carga falhar: recriar as abas perderia o que está sendo editado. -->
    <template v-if="catalog">
      <FfTabs
        variant="segmented"
        :model-value="tab"
        :tabs="tabs"
        label="Partes do cardápio de produtos"
        class="product-tabs"
        @update:model-value="(value) => (tab = value as TabName)"
      />
      <q-tab-panels v-model="tab" keep-alive class="product-panels">
        <q-tab-panel name="categorias"><CategoriesTab :state="state" /></q-tab-panel>
        <q-tab-panel name="produtos"><ProductsTab :state="state" /></q-tab-panel>
        <q-tab-panel name="adicionais"><AddonsTab :state="state" /></q-tab-panel>
      </q-tab-panels>
    </template>
  </PageShell>
</template>

<style scoped>
.product-tabs {
  margin-bottom: 20px;
}

.product-panels {
  background: transparent;
}

.product-panels :deep(.q-tab-panel) {
  padding: 0;
}
</style>
