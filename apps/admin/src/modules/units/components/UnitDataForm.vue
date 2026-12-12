<script setup lang="ts">
// Nome, telefone e endereço: cria (sem id) ou edita (com id) uma unidade (spec 009b).
// Criar termina com o botão Salvar; editar usa a barra presa no rodapé.
import { onMounted } from 'vue';
import LeaveDialog from '../../../components/LeaveDialog.vue';
import FfCard from '../../../components/ui/FfCard.vue';
import FfField from '../../../components/ui/FfField.vue';
import FfNotice from '../../../components/ui/FfNotice.vue';
import FfSaveBar from '../../../components/ui/FfSaveBar.vue';
import { useLeaveGuard } from '../../../composables/useLeaveGuard';
import { useUnitForm } from '../useUnits';

const props = defineProps<{ id?: string | undefined; cancelTo?: string; readonly?: boolean }>();
const emit = defineEmits<{ saved: [] }>();

const { form, loading, saving, error, notice, fieldErrors, dirty, ready, load, save, discard } =
  useUnitForm(props.id);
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
        <FfField
          v-model="form.name"
          label="Nome"
          :disable="loading || readonly"
          :error="fieldErrors.name"
        />
      </FfCard>

      <FfCard aside title="Contato" description="O telefone da unidade.">
        <FfField label="Telefone" help="DDD + número" :error="fieldErrors.phone">
          <template #default="{ id }">
            <q-input
              v-model="form.phone"
              :for="id"
              type="tel"
              inputmode="numeric"
              mask="###########"
              unmasked-value
              outlined
              :disable="loading || readonly"
              :error="fieldErrors.phone !== undefined"
              hide-bottom-space
            />
          </template>
        </FfField>
      </FfCard>

      <FfCard aside title="Endereço" description="Onde fica a unidade.">
        <FfField
          v-model="form.addressLine"
          label="Endereço"
          :disable="loading || readonly"
          :error="fieldErrors.addressLine"
        />
        <div v-if="id === undefined && !readonly" class="unit-form__actions">
          <q-btn
            class="ff-btn"
            type="submit"
            label="Salvar"
            :loading="saving"
            :disable="loading || !ready()"
            color="primary"
            unelevated
            no-caps
          />
          <q-btn class="ff-btn" v-if="cancelTo" label="Cancelar" :to="cancelTo" outline no-caps />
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
