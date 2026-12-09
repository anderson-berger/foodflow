<script setup lang="ts">
// Moldura das telas de Loja: cabeçalho, seletor de unidade e o aviso de quando não há unidade.
import { onMounted } from 'vue';
import PageHeader from '../../../components/PageHeader.vue';
import PageShell from '../../../components/PageShell.vue';
import { useActiveUnitStore } from '../../../stores/active-unit';
import { useSessionStore } from '../../../stores/session';

defineProps<{ title: string; description: string }>();

const session = useSessionStore();
const store = useActiveUnitStore();

onMounted(() => void store.load());
</script>

<template>
  <PageShell narrow>
    <PageHeader eyebrow="Loja" :title="title" :description="description">
      <template v-if="store.showSelector" #actions>
        <q-select
          :model-value="store.activeId"
          :options="store.units"
          option-value="id"
          option-label="name"
          emit-value
          map-options
          outlined
          dense
          label="Unidade"
          style="min-width: 220px"
          @update:model-value="store.select"
        />
      </template>
    </PageHeader>

    <q-banner v-if="store.error" class="bg-red-1 text-negative q-mb-md" role="alert">
      {{ store.error }}
      <template #action>
        <q-btn flat label="Recarregar" @click="store.load" />
      </template>
    </q-banner>
    <q-linear-progress v-if="store.loading && !store.loaded" indeterminate />

    <q-banner
      v-else-if="store.loaded && store.units.length === 0"
      class="bg-orange-1 q-mb-md"
      role="status"
    >
      Você ainda não tem uma unidade. Crie a unidade para configurar a loja.
      <template v-if="session.can('units.create')" #action>
        <q-btn flat color="primary" label="Criar unidade" to="/loja/unidades/nova" />
      </template>
    </q-banner>

    <slot v-else-if="store.activeId" :key="store.activeId" :unit-id="store.activeId" />
  </PageShell>
</template>
