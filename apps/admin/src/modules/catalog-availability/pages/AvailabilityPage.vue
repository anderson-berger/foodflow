<script setup lang="ts">
import type { SoldOutMode } from '@foodflow/contracts';
import { computed, onMounted, ref } from 'vue';
import { availabilityLabel, filterRows, groupBySection } from '../availability';
import { useAvailability } from '../useAvailability';
import FfButton from '../../../components/ui/FfButton.vue';
import FfCard from '../../../components/ui/FfCard.vue';
import FfField from '../../../components/ui/FfField.vue';
import FfNotice from '../../../components/ui/FfNotice.vue';
import FfOptionCards from '../../../components/ui/FfOptionCards.vue';
import FfTag from '../../../components/ui/FfTag.vue';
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

const MODES = [
  {
    value: 'next_day',
    title: 'Às 05:00 do dia seguinte',
    description: 'O item volta sozinho na manhã seguinte.',
  },
  {
    value: 'manual',
    title: 'Só quando alguém reativar',
    description: 'O item fica esgotado até você desligar a chave.',
  },
];

const query = ref('');
const sections = computed(() => groupBySection(filterRows(rows.value, query.value)));
const modeLabel = computed(
  () => MODES.find((mode) => mode.value === settings.value?.soldOutMode)?.title ?? '',
);

onMounted(load);
</script>

<template>
  <PageShell>
    <PageHeader
      eyebrow="Cardápio"
      title="Disponibilidade hoje"
      description="Esgote um item só por hoje. Amanhã ele volta sozinho."
    />
    <FfNotice v-if="notice" tone="attention">{{ notice }}</FfNotice>
    <FfNotice v-if="error" tone="error">
      {{ error }}
      <template #action><FfButton variant="text" label="Recarregar" @click="load" /></template>
    </FfNotice>
    <q-spinner v-if="loading" size="2em" aria-label="Carregando" />

    <div v-if="settings" class="availability">
      <FfCard
        title="Quando o esgotado volta"
        description="Vale para todo item que você esgotar daqui para frente."
      >
        <FfOptionCards
          v-if="canManage"
          :model-value="settings.soldOutMode"
          label="Esgotado volta"
          :options="MODES"
          :disable="saving"
          @update:model-value="(mode: string) => setMode(mode as SoldOutMode)"
        />
        <p v-else class="availability__mode">Esgotado volta: {{ modeLabel }}</p>
      </FfCard>

      <FfField label="Buscar item">
        <template #default="{ id }">
          <q-input :for="id" v-model="query" outlined clearable hide-bottom-space>
            <template #prepend><q-icon name="search" /></template>
          </q-input>
        </template>
      </FfField>

      <p v-if="sections.length === 0" class="availability__empty">Nenhum item encontrado.</p>
      <FfCard v-for="section in sections" :key="section.title" flush :title="section.title">
        <div v-for="row in section.rows" :key="`${row.target}:${row.id}`" class="av-row">
          <div class="av-row__text">
            <div class="av-row__name">{{ row.name }}</div>
            <div v-if="row.parent" class="av-row__parent">{{ row.parent }}</div>
            <FfTag
              v-if="availabilityLabel(row)"
              tone="attention"
              :label="`Esgotado · ${availabilityLabel(row)}`"
              class="av-row__tag"
            />
          </div>
          <q-toggle
            :model-value="row.soldOut"
            color="primary"
            :aria-label="`${row.parent ? `${row.parent} ${row.name}` : row.name}: esgotado`"
            :disable="!canToggle || saving"
            @update:model-value="() => toggle(row)"
          />
        </div>
      </FfCard>
    </div>
  </PageShell>
</template>

<style scoped>
.availability {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.availability__mode,
.availability__empty {
  margin: 0;
  color: var(--ff-text-3);
}

.av-row {
  display: flex;
  gap: 16px;
  align-items: center;
  justify-content: space-between;
  min-height: 56px;
  padding: 8px 28px;
  border-top: 1px solid var(--ff-divider);
}

.av-row:first-child {
  border-top: 0;
}

.av-row__text {
  min-width: 0;
}

.av-row__name {
  font-size: 16px;
  font-weight: 700;
}

.av-row__parent {
  font-size: 13px;
  color: var(--ff-text-3);
}

.av-row__tag {
  margin-top: 4px;
}

@media (max-width: 599px) {
  .av-row {
    padding-inline: 18px;
  }
}
</style>
