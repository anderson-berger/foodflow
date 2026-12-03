<script setup lang="ts">
import { copyToClipboard } from 'quasar';
import { ref } from 'vue';
import { PAYMENT_LABELS, PIX_KEY_TYPES } from '../settings-form';
import type { UnitOperationState } from '../useUnitOperation';

const props = defineProps<{ unitId: string; state: UnitOperationState }>();
const { form, preview, saving, canManage, saveSettings, previewPix } = props.state;

const copied = ref(false);

async function copy() {
  await copyToClipboard(preview.value);
  copied.value = true;
}

async function generate() {
  copied.value = false;
  await previewPix();
}
</script>

<template>
  <div style="max-width: 640px">
    <q-form class="column q-gutter-y-sm" @submit="saveSettings">
      <h2 class="text-subtitle1 q-mt-none q-mb-none">Formas de pagamento</h2>
      <q-toggle
        v-for="payment in PAYMENT_LABELS"
        :key="payment.key"
        v-model="form.payments[payment.key]"
        :label="payment.label"
        :disable="!canManage"
      />

      <template v-if="form.payments.pix">
        <h2 class="text-subtitle1 q-mb-none">Chave Pix</h2>
        <q-select
          v-model="form.pix.keyType"
          :options="PIX_KEY_TYPES"
          label="Tipo de chave"
          emit-value
          map-options
          :disable="!canManage"
        />
        <q-input v-model="form.pix.key" label="Chave Pix" maxlength="77" :disable="!canManage" />
        <q-input
          v-model="form.pix.merchantName"
          label="Nome do recebedor"
          hint="Até 25 caracteres"
          maxlength="25"
          :disable="!canManage"
        />
        <q-input
          v-model="form.pix.merchantCity"
          label="Cidade do recebedor"
          hint="Até 15 caracteres"
          maxlength="15"
          :disable="!canManage"
        />
      </template>

      <div v-if="canManage" class="row">
        <q-btn type="submit" color="primary" label="Salvar" :loading="saving" />
      </div>
    </q-form>

    <section v-if="form.payments.pix && canManage" class="q-mt-lg">
      <h2 class="text-subtitle1 q-mt-none q-mb-sm">Como o cliente vai ver</h2>
      <p class="text-caption">
        Gera o "copia e cola" de R$ 1,00 com a chave gravada. Cole no app do banco para testar. Se
        mudou a chave, salve antes.
      </p>
      <q-btn outline label="Gerar prévia de R$ 1,00" @click="generate" />
      <div v-if="preview" class="row items-center q-gutter-sm q-mt-sm">
        <q-input
          :model-value="preview"
          readonly
          outlined
          dense
          label="Pix copia e cola"
          class="col"
        />
        <q-btn outline label="Copiar" @click="copy" />
        <span v-if="copied" role="status">Copiado.</span>
      </div>
    </section>
  </div>
</template>
