<script setup lang="ts">
import { PLATFORM_TENANT_PAGE_SIZE, type PlatformTenant } from '@foodflow/contracts';
import { computed, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { api } from '../boot/api';
import TenantTable from '../components/TenantTable.vue';
import { errorMessage } from '../errors';

// Busca e página ficam na URL: voltar do detalhe reabre a mesma página (decisão 204).
const route = useRoute();
const router = useRouter();

const queryText = (value: unknown) => (typeof value === 'string' ? value : '');
const queryPage = (value: unknown) => {
  const n = Number(queryText(value));
  return Number.isInteger(n) && n >= 1 ? n : 1;
};

const tenants = ref<PlatformTenant[]>([]);
const total = ref(0);
const loading = ref(true);
const error = ref<string | null>(null);
const search = ref(queryText(route.query.q));
const page = computed(() => queryPage(route.query.page));
const pages = computed(() => Math.max(1, Math.ceil(total.value / PLATFORM_TENANT_PAGE_SIZE)));

const range = computed(() => {
  if (total.value === 0) return '';
  const first = (page.value - 1) * PLATFORM_TENANT_PAGE_SIZE + 1;
  const last = first + tenants.value.length - 1;
  const of = total.value.toLocaleString('pt-BR');
  return total.value === 1 ? '1 restaurante' : `${first}–${last} de ${of} restaurantes`;
});

function go(next: { q?: string; page?: number }) {
  const q = (next.q ?? queryText(route.query.q)).trim();
  const target = next.page ?? 1;
  void router.replace({
    query: { ...(q ? { q } : {}), ...(target > 1 ? { page: String(target) } : {}) },
  });
}

async function load() {
  loading.value = true;
  error.value = null;
  try {
    const q = queryText(route.query.q).trim();
    const result = await api.listTenants({
      page: page.value,
      pageSize: PLATFORM_TENANT_PAGE_SIZE,
      ...(q ? { q } : {}),
    });
    // Página além da última (URL velha, restaurante apagado): vai para a última.
    if (result.items.length === 0 && result.total > 0 && page.value > 1) {
      go({ page: Math.ceil(result.total / PLATFORM_TENANT_PAGE_SIZE) });
      return;
    }
    tenants.value = result.items;
    total.value = result.total;
  } catch (err) {
    error.value = errorMessage(err);
  } finally {
    loading.value = false;
  }
}

watch(() => [route.query.q, route.query.page], load, { immediate: true });
// O "voltar" do navegador muda a URL: o campo acompanha.
watch(
  () => route.query.q,
  (q) => {
    if (queryText(q) !== (search.value ?? '').trim()) search.value = queryText(q);
  },
);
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
        debounce="300"
        label="Buscar por nome ou endereço"
        class="q-mb-md"
        data-test="search"
        @update:model-value="(value) => go({ q: String(value ?? '') })"
      >
        <template #prepend><q-icon name="search" /></template>
      </q-input>

      <q-banner v-if="error" class="bg-red-1 text-negative q-mb-md" role="alert">
        {{ error }}
        <template #action><q-btn flat label="Tentar de novo" @click="load" /></template>
      </q-banner>
      <template v-else>
        <TenantTable :tenants="tenants" :loading="loading" />
        <div
          v-if="total > 0"
          class="row items-center justify-between q-mt-md"
          style="gap: 8px"
          data-test="pager"
        >
          <span class="text-body2 text-grey-8" data-test="range">{{ range }}</span>
          <q-pagination
            v-if="pages > 1"
            :model-value="page"
            :max="pages"
            :max-pages="$q.screen.lt.sm ? 5 : 7"
            direction-links
            boundary-links
            boundary-numbers
            @update:model-value="(value: number) => go({ page: value })"
          />
        </div>
      </template>
    </div>
  </q-page>
</template>
