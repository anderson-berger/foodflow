<script setup lang="ts">
// O modo do esgotado (decisão 191): escolhido uma vez, fora do dia a dia. Só o dono troca.
import type { CatalogSettings, SoldOutMode } from '@foodflow/contracts';
import { computed, onMounted, shallowRef } from 'vue';
import { api } from '../../../boot/api';
import { errorMessage } from '../../../errors';
import FfCard from '../../../components/ui/FfCard.vue';
import FfOptionCards from '../../../components/ui/FfOptionCards.vue';
import type { MenuConfigState } from '../useMenuConfig';

const props = defineProps<{ state: MenuConfigState }>();
const { saving, error, canManage, save } = props.state;

const settings = shallowRef<CatalogSettings | null>(null);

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

const modeLabel = computed(
  () => MODES.find((mode) => mode.value === settings.value?.soldOutMode)?.title ?? '',
);

/** O modo vem de outra rota: carrega ao abrir e depois de cada gravação (o version muda). */
async function loadSettings() {
  try {
    settings.value = await api.getCatalogSettings();
  } catch (err) {
    error.value = errorMessage(err);
  }
}

async function setMode(mode: SoldOutMode) {
  await save(() =>
    api.putCatalogSettings({ version: settings.value?.version ?? 0, soldOutMode: mode }),
  );
  await loadSettings();
}

onMounted(loadSettings);
</script>

<template>
  <FfCard
    v-if="settings"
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
    <p v-else class="soldout__mode">Esgotado volta: {{ modeLabel }}</p>
  </FfCard>
</template>

<style scoped>
.soldout__mode {
  margin: 0;
  color: var(--ff-text-3);
}
</style>
