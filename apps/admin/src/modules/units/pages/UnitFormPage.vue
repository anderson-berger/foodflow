<script setup lang="ts">
import { onMounted } from 'vue';
import { useRouter } from 'vue-router';
import { useUnitForm } from '../useUnits';

/** O :id da rota; ausente em /unidades/nova. */
const props = defineProps<{ id?: string }>();

const router = useRouter();
const { form, loading, saving, error, notice, fieldErrors, ready, load, save } = useUnitForm(
  props.id,
);

onMounted(load);

async function submit() {
  if (await save()) await router.push('/unidades');
}
</script>

<template>
  <q-page padding>
    <h1 class="text-h5 q-mt-none">{{ props.id ? 'Editar unidade' : 'Nova unidade' }}</h1>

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
        :error="fieldErrors.phone !== undefined"
        :error-message="fieldErrors.phone"
      />
      <q-input
        v-model="form.addressLine"
        label="Endereço"
        :disable="loading"
        :error="fieldErrors.addressLine !== undefined"
        :error-message="fieldErrors.addressLine"
      />
      <div class="row q-gutter-sm q-mt-md">
        <q-btn
          type="submit"
          color="primary"
          label="Salvar"
          :loading="saving"
          :disable="loading || !ready()"
        />
        <q-btn flat label="Cancelar" to="/unidades" />
      </div>
    </q-form>
  </q-page>
</template>
