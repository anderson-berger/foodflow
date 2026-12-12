<script setup lang="ts">
// Botão e diálogo do "Pedido sem resposta". Uma instância por unidade (a página usa :key).
import { computed, onMounted, ref } from 'vue';
import FfField from '../../../components/ui/FfField.vue';
import FfNotice from '../../../components/ui/FfNotice.vue';
import { AUTO_CANCEL_OPTIONS } from '../../units/settings-form';
import { useUnitOperation } from '../../units/useUnitOperation';
import { autoCancelLabel } from '../auto-cancel';

const props = defineProps<{ unitId: string }>();

const state = useUnitOperation(props.unitId);
const open = ref(false);
const minutes = ref<number | null>(null);

const label = computed(() =>
  state.operation.value ? autoCancelLabel(state.operation.value.settings.autoCancelMinutes) : '',
);

function show() {
  state.error.value = null;
  state.notice.value = null;
  minutes.value = state.form.autoCancelMinutes;
  open.value = true;
}

async function save() {
  state.form.autoCancelMinutes = minutes.value;
  if (await state.saveSettings()) open.value = false;
}

onMounted(() => {
  if (state.canManage.value) void state.load();
});
</script>

<template>
  <q-btn
    v-if="state.canManage.value && state.operation.value"
    class="ff-btn auto-cancel__open"
    icon="schedule"
    :label="label"
    data-testid="auto-cancel-open"
    @click="show"
    outline
    no-caps
    dense
  />
  <q-dialog v-model="open">
    <q-card class="dialog-card">
      <q-card-section>
        <h2 class="dialog-card__title">Pedido sem resposta</h2>
        <p class="dialog-card__text">Pedido que ficar em Novos esse tempo é cancelado sozinho.</p>
      </q-card-section>
      <q-card-section class="dialog-card__body">
        <FfField label="Cancelar pedido sem resposta">
          <template #default="{ id }">
            <q-select
              v-model="minutes"
              :for="id"
              :options="AUTO_CANCEL_OPTIONS"
              emit-value
              map-options
              outlined
            />
          </template>
        </FfField>
        <FfNotice v-if="state.error.value" tone="error">{{ state.error.value }}</FfNotice>
        <FfNotice v-if="state.notice.value" tone="attention">{{ state.notice.value }}</FfNotice>
      </q-card-section>
      <q-card-actions align="right" class="dialog-card__actions">
        <q-btn class="ff-btn" label="Cancelar" @click="open = false" outline no-caps />
        <q-btn
          class="ff-btn"
          label="Salvar"
          :loading="state.saving.value"
          @click="save"
          color="primary"
          unelevated
          no-caps
        />
      </q-card-actions>
    </q-card>
  </q-dialog>
</template>

<style scoped>
.auto-cancel__open {
  min-height: 48px;
}

.dialog-card {
  width: min(440px, 92vw);
  border-radius: var(--ff-radius-card);
}

.dialog-card__title {
  line-height: 1.3;
  margin: 0;
  font-size: 20px;
  font-weight: 700;
}

.dialog-card__text {
  line-height: 1.45;
  margin: 8px 0 0;
  color: var(--ff-text-secondary);
}

.dialog-card__body {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.dialog-card__actions {
  gap: 8px;
  padding: 8px 16px 20px;
}
</style>
