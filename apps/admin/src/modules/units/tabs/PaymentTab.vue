<script setup lang="ts">
// Pagamento (spec 009b): um cartão por forma e um Salvar só, na barra presa no rodapé.
import { copyToClipboard } from 'quasar';
import { computed, ref } from 'vue';
import LeaveDialog from '../../../components/LeaveDialog.vue';
import FfCard from '../../../components/ui/FfCard.vue';
import FfSaveBar from '../../../components/ui/FfSaveBar.vue';
import { useLeaveGuard } from '../../../composables/useLeaveGuard';
import { settingsDirty } from '../delivery-form';
import { PAYMENT_LABELS, PIX_KEY_TYPES, toSettingsForm } from '../settings-form';
import type { UnitOperationState } from '../useUnitOperation';

const props = defineProps<{ unitId: string; state: UnitOperationState }>();
const { operation, form, preview, saving, canManage, saveSettings, previewPix } = props.state;

const copied = ref(false);

async function copy() {
  await copyToClipboard(preview.value);
  copied.value = true;
}

async function generate() {
  copied.value = false;
  await previewPix();
}

const dirty = computed(() =>
  operation.value && canManage.value ? settingsDirty(operation.value.settings, form) : false,
);
const { leaveOpen, answer } = useLeaveGuard(dirty);

function discard() {
  if (operation.value) Object.assign(form, toSettingsForm(operation.value.settings));
}

const HELP: Record<(typeof PAYMENT_LABELS)[number]['key'], string> = {
  cash: 'O cliente paga na entrega ou na retirada.',
  pix: 'O cliente paga pelo app do banco.',
  credit: 'Maquininha na entrega ou na retirada.',
  debit: 'Maquininha na entrega ou na retirada.',
  mealVoucher: 'Maquininha na entrega ou na retirada.',
};
</script>

<template>
  <div>
    <FfCard
      aside
      title="Formas de pagamento"
      description="As formas que o cliente pode escolher ao fechar o pedido."
    >
      <q-item
        tag="label"
        v-for="payment in PAYMENT_LABELS"
        :key="payment.key"
        class="q-px-none"
        :disable="!canManage"
      >
        <q-item-section>
          <q-item-label class="text-weight-bold">{{ payment.label }}</q-item-label>
          <q-item-label v-if="HELP[payment.key]" caption>{{ HELP[payment.key] }}</q-item-label>
        </q-item-section>
        <q-item-section side>
          <q-toggle
            v-model="form.payments[payment.key]"
            color="primary"
            :disable="!canManage"
            :aria-label="payment.label"
          />
        </q-item-section>
      </q-item>
    </FfCard>

    <FfCard
      aside
      v-if="form.payments.pix"
      title="Chave Pix"
      description="Para onde o dinheiro do Pix vai."
    >
      <div class="pay__grid">
        <q-select
          v-model="form.pix.keyType"
          :options="PIX_KEY_TYPES"
          emit-value
          map-options
          :disable="!canManage"
          outlined
          stack-label
          label="Tipo de chave"
          hide-bottom-space
        />
        <q-input
          v-model="form.pix.key"
          :disable="!canManage"
          outlined
          stack-label
          label="Chave Pix"
          hide-bottom-space
        />
        <q-input
          v-model="form.pix.merchantName"
          :disable="!canManage"
          outlined
          stack-label
          label="Nome do recebedor"
          hint="Até 25 caracteres"
        />
        <q-input
          v-model="form.pix.merchantCity"
          :disable="!canManage"
          outlined
          stack-label
          label="Cidade do recebedor"
          hint="Até 15 caracteres"
        />
      </div>
    </FfCard>

    <FfCard
      aside
      v-if="form.payments.pix && canManage"
      title="Como o cliente vai ver"
      description="Gera o “copia e cola” de R$ 1,00 com a chave gravada. Cole no app do banco para testar. Se mudou a chave, salve antes."
    >
      <div>
        <q-btn label="Gerar prévia de R$ 1,00" @click="generate" outline no-caps />
      </div>
      <div v-if="preview" class="pay__preview">
        <q-input
          :model-value="preview"
          readonly
          outlined
          stack-label
          label="Pix copia e cola"
          hide-bottom-space
        />
        <q-btn label="Copiar" @click="copy" outline no-caps />
        <span v-if="copied" role="status">Copiado.</span>
      </div>
    </FfCard>

    <FfSaveBar
      v-if="canManage"
      :dirty="dirty"
      :saving="saving"
      @save="saveSettings"
      @discard="discard"
    />

    <LeaveDialog v-model="leaveOpen" @answer="answer" />
  </div>
</template>

<style scoped>
.pay__grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}

.pay__preview {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto auto;
  gap: 12px;
  align-items: end;
}

@media (max-width: 599px) {
  .pay__grid,
  .pay__preview {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
