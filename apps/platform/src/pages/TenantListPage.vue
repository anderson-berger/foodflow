<script setup lang="ts">
import type { PlatformTenant } from '@foodflow/contracts';
import { computed, onMounted, ref } from 'vue';
import { api } from '../boot/api';
import TenantTable from '../components/TenantTable.vue';
import { errorMessage } from '../errors';

const tenants = ref<PlatformTenant[]>([]);
const loading = ref(true);
const error = ref<string | null>(null);
const search = ref('');

const normalize = (text: string) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// A busca é no front: a lista inteira já veio.
const shown = computed(() => {
  const term = normalize(search.value.trim());
  if (term === '') return tenants.value;
  return tenants.value.filter(
    ({ name, slug }) => normalize(name).includes(term) || slug.includes(term),
  );
});

async function load() {
  loading.value = true;
  error.value = null;
  try {
    tenants.value = await api.listTenants();
  } catch (err) {
    error.value = errorMessage(err);
  } finally {
    loading.value = false;
  }
}

onMounted(load);
</script>

<template>
  <q-page class="q-pa-md">
    <div class="page-wide">
      <div class="row items-center justify-between no-wrap q-mb-md" style="gap: 12px">
        <h1 class="text-h5 q-my-none">Restaurantes</h1>
        <div>
          <q-btn
            color="primary"
            icon="add"
            :label="$q.screen.lt.sm ? 'Novo' : 'Novo restaurante'"
            aria-label="Novo restaurante"
            no-wrap
            to="/restaurantes/novo"
            data-test="new-tenant"
          />
        </div>
      </div>

      <q-input
        v-model="search"
        outlined
        dense
        clearable
        label="Buscar por nome ou endereço"
        class="q-mb-md"
        data-test="search"
      >
        <template #prepend><q-icon name="search" /></template>
      </q-input>

      <q-banner v-if="error" class="bg-red-1 text-negative q-mb-md" role="alert">
        {{ error }}
        <template #action><q-btn flat label="Tentar de novo" @click="load" /></template>
      </q-banner>
      <div v-if="loading" class="text-center q-pa-lg"><q-spinner size="32px" /></div>
      <TenantTable v-else-if="!error" :tenants="shown" />
    </div>
  </q-page>
</template>
