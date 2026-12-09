<script setup lang="ts">
import { computed, onMounted } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import AddonsTab from '../tabs/AddonsTab.vue';
import CategoriesTab from '../tabs/CategoriesTab.vue';
import ProductsTab from '../tabs/ProductsTab.vue';
import { TABS, tabFrom, type TabName } from '../tabs';
import { useProductCatalog } from '../useProductCatalog';
import PageHeader from '../../../components/PageHeader.vue';
import PageShell from '../../../components/PageShell.vue';

const state = useProductCatalog();
const { catalog, loading, error, notice, canManage, load } = state;

const route = useRoute();
const router = useRouter();
const tab = computed({
  get: () => tabFrom(route.query.aba),
  set: (aba: TabName) => void router.replace({ query: { ...route.query, aba } }),
});

onMounted(load);
</script>

<template>
  <PageShell>
    <PageHeader title="Cardápio de produtos" description="Categorias, produtos e adicionais." />

    <q-banner v-if="notice" class="bg-orange-1 q-mb-md" role="alert">{{ notice }}</q-banner>
    <q-banner v-if="error" class="bg-red-1 text-negative q-mb-md" role="alert">
      {{ error }}
      <template #action>
        <q-btn flat label="Recarregar" @click="load" />
      </template>
    </q-banner>
    <p v-if="catalog && !canManage" class="text-grey-8">Somente leitura.</p>
    <q-spinner v-if="loading" size="2em" aria-label="Carregando" />

    <!-- Só some se a carga falhar: recriar as abas perderia o que está sendo editado. -->
    <template v-if="catalog">
      <q-tabs v-model="tab" align="left" outside-arrows mobile-arrows>
        <q-tab v-for="entry in TABS" :key="entry.name" :name="entry.name" :label="entry.label" />
      </q-tabs>
      <q-separator />
      <q-tab-panels v-model="tab" keep-alive>
        <q-tab-panel name="categorias"><CategoriesTab :state="state" /></q-tab-panel>
        <q-tab-panel name="produtos"><ProductsTab :state="state" /></q-tab-panel>
        <q-tab-panel name="adicionais"><AddonsTab :state="state" /></q-tab-panel>
      </q-tab-panels>
    </template>
  </PageShell>
</template>
