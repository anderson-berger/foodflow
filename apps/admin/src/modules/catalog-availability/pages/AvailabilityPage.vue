<script setup lang="ts">
import type { SoldOutMode } from '@foodflow/contracts';
import { computed, onMounted, ref } from 'vue';
import { availabilityLabel, filterRows, groupBySection } from '../availability';
import { useAvailability } from '../useAvailability';
import PageHeader from '../../../components/PageHeader.vue';
import PageShell from '../../../components/PageShell.vue';

const {
  settings,
  rows,
  loading,
  saving,
  error,
  notice,
  canToggle,
  canManage,
  load,
  toggle,
  setMode,
} = useAvailability();

const MODES: { value: SoldOutMode; label: string }[] = [
  { value: 'next_day', label: 'Às 05:00 do dia seguinte' },
  { value: 'manual', label: 'Só quando alguém reativar' },
];

const query = ref('');
const sections = computed(() => groupBySection(filterRows(rows.value, query.value)));
const modeLabel = computed(
  () => MODES.find((mode) => mode.value === settings.value?.soldOutMode)?.label ?? '',
);

onMounted(load);
</script>

<template>
  <PageShell>
    <PageHeader title="Disponibilidade" description="Ligue e desligue itens só por hoje." />

    <q-banner v-if="notice" class="bg-orange-1 q-mb-md" role="alert">{{ notice }}</q-banner>
    <q-banner v-if="error" class="bg-red-1 text-negative q-mb-md" role="alert">
      {{ error }}
      <template #action>
        <q-btn flat label="Recarregar" @click="load" />
      </template>
    </q-banner>
    <q-spinner v-if="loading" size="2em" aria-label="Carregando" />

    <template v-if="settings">
      <div class="row items-center q-col-gutter-md q-mb-md">
        <div class="col-12 col-sm-6">
          <q-input v-model="query" label="Buscar" clearable dense outlined>
            <template #prepend><q-icon name="search" /></template>
          </q-input>
        </div>
        <div class="col-12 col-sm-6">
          <q-select
            v-if="canManage"
            :model-value="settings.soldOutMode"
            label="Esgotado volta"
            emit-value
            map-options
            dense
            outlined
            :options="MODES"
            :disable="saving"
            @update:model-value="(mode: SoldOutMode) => setMode(mode)"
          />
          <span v-else>Esgotado volta: {{ modeLabel }}</span>
        </div>
      </div>

      <p v-if="sections.length === 0">Nenhum item encontrado.</p>
      <section v-for="section in sections" :key="section.title" class="q-mb-md">
        <h2 class="text-h6 q-mb-sm">{{ section.title }}</h2>
        <q-list bordered separator class="full-width">
          <q-item v-for="row in section.rows" :key="`${row.target}:${row.id}`">
            <q-item-section>
              <q-item-label>{{ row.name }}</q-item-label>
              <q-item-label v-if="row.parent" caption>{{ row.parent }}</q-item-label>
              <q-item-label v-if="availabilityLabel(row)" caption class="text-negative">
                {{ availabilityLabel(row) }}
              </q-item-label>
            </q-item-section>
            <q-item-section side>
              <q-toggle
                :model-value="row.soldOut"
                label="Esgotado"
                :aria-label="`${row.parent ? `${row.parent} ${row.name}` : row.name}: esgotado`"
                :disable="!canToggle || saving"
                @update:model-value="() => toggle(row)"
              />
            </q-item-section>
          </q-item>
        </q-list>
      </section>
    </template>
  </PageShell>
</template>
