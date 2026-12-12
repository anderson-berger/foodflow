<script setup lang="ts">
// Molde: modules/pizza-catalog/pages/PizzaCatalogPage.vue.
import { computed, onMounted } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import CategoriesTab from '../tabs/CategoriesTab.vue';
import OptionsTab from '../tabs/OptionsTab.vue';
import IngredientsTab from '../tabs/IngredientsTab.vue';
import SizesTab from '../tabs/SizesTab.vue';
import SoldOutTab from '../tabs/SoldOutTab.vue';
import TiersTab from '../tabs/TiersTab.vue';
import { TABS, tabFrom, type TabName } from '../tabs';
import { useMenuConfig } from '../useMenuConfig';
import FfButton from '../../../components/ui/FfButton.vue';
import FfNotice from '../../../components/ui/FfNotice.vue';
import FfTabs, { type FfTab } from '../../../components/ui/FfTabs.vue';
import PageHeader from '../../../components/PageHeader.vue';
import PageShell from '../../../components/PageShell.vue';

const state = useMenuConfig();
const { menu, loading, error, notice, load } = state;

const route = useRoute();
const router = useRouter();
const tab = computed<TabName>({
  get: () => tabFrom(route.query.aba),
  set: (aba: TabName) => void router.replace({ query: { ...route.query, aba } }),
});

const tabs = computed<FfTab[]>(() => {
  const counts: Record<TabName, number | undefined> = {
    categorias: menu.value?.categories.length,
    tamanhos: menu.value?.grids.reduce((total, grid) => total + grid.sizes.length, 0),
    faixas: menu.value?.tiers.length,
    adicionais: menu.value?.optionGroups.length,
    ingredientes: menu.value?.ingredients.length,
    esgotado: undefined,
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
      title="Configuração"
      description="Categorias, tamanhos, faixas de preço, adicionais, ingredientes e quando o esgotado volta. Mudanças aparecem na loja na hora."
    />
    <FfNotice v-if="notice" tone="attention">{{ notice }}</FfNotice>
    <FfNotice v-if="error" tone="error">
      {{ error }}
      <template #action><FfButton variant="text" label="Recarregar" @click="load" /></template>
    </FfNotice>
    <q-spinner v-if="loading" size="2em" aria-label="Carregando" />

    <!-- Só some se a carga falhar: recriar as abas perderia o que está sendo editado. -->
    <template v-if="menu">
      <FfTabs
        variant="segmented"
        :model-value="tab"
        :tabs="tabs"
        label="Partes da configuração do cardápio"
        class="config-tabs"
        @update:model-value="(value) => (tab = value as TabName)"
      />
      <q-tab-panels v-model="tab" keep-alive class="config-panels">
        <q-tab-panel name="categorias"><CategoriesTab :state="state" /></q-tab-panel>
        <q-tab-panel name="tamanhos"><SizesTab :state="state" /></q-tab-panel>
        <q-tab-panel name="faixas"><TiersTab :state="state" /></q-tab-panel>
        <q-tab-panel name="adicionais"><OptionsTab :state="state" /></q-tab-panel>
        <q-tab-panel name="ingredientes"><IngredientsTab :state="state" /></q-tab-panel>
        <q-tab-panel name="esgotado"><SoldOutTab :state="state" /></q-tab-panel>
      </q-tab-panels>
    </template>
  </PageShell>
</template>

<style scoped>
.config-tabs {
  margin-bottom: 20px;
}

.config-panels {
  background: transparent;
}

.config-panels :deep(.q-tab-panel) {
  padding: 0;
}
</style>
