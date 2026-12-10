<script setup lang="ts">
import { computed, onMounted } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import FlavorsTab from '../tabs/FlavorsTab.vue';
import OptionsTab from '../tabs/OptionsTab.vue';
import RulesTab from '../tabs/RulesTab.vue';
import SizesTab from '../tabs/SizesTab.vue';
import TiersTab from '../tabs/TiersTab.vue';
import { TABS, tabFrom, type TabName } from '../tabs';
import { usePizzaCatalog } from '../usePizzaCatalog';
import FfButton from '../../../components/ui/FfButton.vue';
import FfNotice from '../../../components/ui/FfNotice.vue';
import FfTabs, { type FfTab } from '../../../components/ui/FfTabs.vue';
import PageHeader from '../../../components/PageHeader.vue';
import PageShell from '../../../components/PageShell.vue';

const state = usePizzaCatalog();
const { catalog, loading, error, notice, load } = state;

const route = useRoute();
const router = useRouter();
const tab = computed<TabName>({
  get: () => tabFrom(route.query.aba),
  set: (aba: TabName) => void router.replace({ query: { ...route.query, aba } }),
});

/** Contador em toda aba que é lista. Regras não é lista. */
const tabs = computed<FfTab[]>(() => {
  const counts: Partial<Record<TabName, number | undefined>> = {
    sabores: catalog.value?.flavors.length,
    tamanhos: catalog.value?.sizes.length,
    faixas: catalog.value?.tiers.length,
    opcoes: catalog.value?.optionGroups.length,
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
      title="Pizzas"
      description="Mudanças aparecem na loja na hora."
    />
    <FfNotice v-if="notice" tone="attention">{{ notice }}</FfNotice>
    <FfNotice v-if="error" tone="error">
      {{ error }}
      <template #action><FfButton variant="text" label="Recarregar" @click="load" /></template>
    </FfNotice>
    <q-spinner v-if="loading" size="2em" aria-label="Carregando" />

    <!-- Só some se a carga falhar: recriar as abas perderia o que está sendo editado. -->
    <template v-if="catalog">
      <FfTabs
        variant="segmented"
        :model-value="tab"
        :tabs="tabs"
        label="Partes do cardápio de pizzas"
        class="pizza-tabs"
        @update:model-value="(value) => (tab = value as TabName)"
      />
      <q-tab-panels v-model="tab" keep-alive class="pizza-panels">
        <q-tab-panel name="tamanhos"><SizesTab :state="state" /></q-tab-panel>
        <q-tab-panel name="faixas"><TiersTab :state="state" /></q-tab-panel>
        <q-tab-panel name="sabores"><FlavorsTab :state="state" /></q-tab-panel>
        <q-tab-panel name="opcoes"><OptionsTab :state="state" /></q-tab-panel>
        <q-tab-panel name="regras"><RulesTab :state="state" /></q-tab-panel>
      </q-tab-panels>
    </template>
  </PageShell>
</template>

<style scoped>
.pizza-tabs {
  margin-bottom: 20px;
}

.pizza-panels {
  background: transparent;
}

.pizza-panels :deep(.q-tab-panel) {
  padding: 0;
}
</style>
