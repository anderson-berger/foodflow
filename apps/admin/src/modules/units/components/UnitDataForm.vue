<script setup lang="ts">
// Nome, telefone e endereço: cria (sem id) ou edita (com id) uma unidade.
import { onMounted } from 'vue';
import { useUnitForm } from '../useUnits';

const props = defineProps<{ id?: string | undefined; cancelTo?: string; readonly?: boolean }>();
const emit = defineEmits<{ saved: [] }>();

const { form, loading, saving, error, notice, fieldErrors, ready, load, save } = useUnitForm(
  props.id,
);

onMounted(() => void load());

async function submit() {
  if (await save()) emit('saved');
}
</script>

<template>
  <div>
    <q-banner v-if="notice" class="bg-orange-1 q-mb-md" role="alert">{{ notice }}</q-banner>
    <q-banner v-if="error" class="bg-red-1 text-negative q-mb-md" role="alert">
      {{ error }}
    </q-banner>
    <q-linear-progress v-if="loading" indeterminate />

    <q-form class="column q-gutter-y-sm" style="max-width: 480px" @submit="submit">
      <q-input
        v-model="form.name"
        label="Nome"
        :disable="loading"
        :readonly="readonly"
        :error="fieldErrors.name !== undefined"
        :error-message="fieldErrors.name"
      />
      <q-input
        v-model="form.phone"
        label="Telefone"
        hint="DDD + número"
        type="tel"
        inputmode="numeric"
        mask="###########"
        unmasked-value
        :disable="loading"
        :readonly="readonly"
        :error="fieldErrors.phone !== undefined"
        :error-message="fieldErrors.phone"
      />
      <q-input
        v-model="form.addressLine"
        label="Endereço"
        :disable="loading"
        :readonly="readonly"
        :error="fieldErrors.addressLine !== undefined"
        :error-message="fieldErrors.addressLine"
      />
      <div v-if="!readonly || cancelTo" class="row q-gutter-sm q-mt-md">
        <q-btn
          v-if="!readonly"
          type="submit"
          color="primary"
          label="Salvar"
          :loading="saving"
          :disable="loading || !ready()"
        />
        <q-btn v-if="cancelTo" flat label="Cancelar" :to="cancelTo" />
      </div>
    </q-form>
  </div>
</template>
