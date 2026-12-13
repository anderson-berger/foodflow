<script setup lang="ts">
// Nome, telefone e endereço: cria (sem id) ou edita (com id) uma unidade (spec 009b).
// Criar termina com o botão Salvar; editar usa a barra presa no rodapé.
import { onMounted } from 'vue';
import LeaveDialog from '../../../components/LeaveDialog.vue';
import FfCard from '../../../components/ui/FfCard.vue';
import FfNotice from '../../../components/ui/FfNotice.vue';
import FfSaveBar from '../../../components/ui/FfSaveBar.vue';
import { useLeaveGuard } from '../../../composables/useLeaveGuard';
import { useUnitForm } from '../useUnits';
import UnitAddressFields from './UnitAddressFields.vue';

const props = defineProps<{ id?: string | undefined; cancelTo?: string; readonly?: boolean }>();
const emit = defineEmits<{ saved: [] }>();

const {
  form,
  loading,
  saving,
  error,
  notice,
  fieldErrors,
  legacyLine,
  dirty,
  ready,
  load,
  save,
  discard,
} = useUnitForm(props.id);
const { leaveOpen, answer } = useLeaveGuard(dirty);

onMounted(() => void load());

async function submit() {
  if (!(await save())) return;
  // Na edição, o gravado volta da API: a barra some e o próximo salvar usa o version novo.
  if (props.id !== undefined) await load();
  emit('saved');
}
</script>

<template>
  <div>
    <FfNotice v-if="notice" tone="attention">{{ notice }}</FfNotice>
    <FfNotice v-if="error" tone="error">{{ error }}</FfNotice>
    <q-linear-progress v-if="loading" indeterminate />

    <form @submit.prevent="submit">
      <FfCard
        aside
        title="Identificação"
        description="O nome da loja que aparece no checkout e nos pedidos."
      >
        <q-input
          v-model="form.name"
          :disable="loading || readonly"
          outlined
          stack-label
          label="Nome"
          :error="!!fieldErrors.name"
          :error-message="fieldErrors.name ?? undefined"
          hide-bottom-space
        />
      </FfCard>

      <FfCard aside title="Contato" description="O telefone da unidade.">
        <q-input
          v-model="form.phone"
          type="tel"
          inputmode="numeric"
          mask="###########"
          unmasked-value
          :disable="loading || readonly"
          outlined
          stack-label
          label="Telefone"
          hint="DDD + número"
          :error="!!fieldErrors.phone"
          :error-message="fieldErrors.phone ?? undefined"
        />
      </FfCard>

      <FfCard
        aside
        title="Endereço"
        description="Digite o CEP e arraste o pino até a porta da loja. É daqui que sai o mapa de entrega."
      >
        <UnitAddressFields
          v-model="form.address"
          :errors="fieldErrors"
          :disable="loading || readonly"
          :legacy-line="legacyLine"
        />
        <div v-if="id === undefined && !readonly" class="unit-form__actions">
          <q-btn
            type="submit"
            label="Salvar"
            :loading="saving"
            :disable="loading || !ready()"
            color="primary"
            unelevated
            no-caps
          />
          <q-btn v-if="cancelTo" label="Cancelar" :to="cancelTo" outline no-caps />
        </div>
      </FfCard>
    </form>

    <FfSaveBar
      v-if="id !== undefined && !readonly"
      :dirty="dirty"
      :saving="saving"
      @save="submit"
      @discard="discard"
    />
    <LeaveDialog v-model="leaveOpen" @answer="answer" />
  </div>
</template>

<style scoped>
.unit-form__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}
</style>
