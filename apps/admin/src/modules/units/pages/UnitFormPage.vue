<script setup lang="ts">
import { computed, onMounted } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import DeliveryTab from '../tabs/DeliveryTab.vue';
import PaymentTab from '../tabs/PaymentTab.vue';
import ShiftsTab from '../tabs/ShiftsTab.vue';
import { useUnitOperation } from '../useUnitOperation';
import { useUnitForm } from '../useUnits';

/** O :id da rota; ausente em /loja/unidades/nova. */
const props = defineProps<{ id?: string }>();

const router = useRouter();
const route = useRoute();
const { form, loading, saving, error, notice, fieldErrors, ready, load, save } = useUnitForm(
  props.id,
);

// As abas só existem ao editar; criar continua só com os dados.
const TABS = [
  { name: 'dados', label: 'Dados' },
  { name: 'horarios', label: 'Horários' },
  { name: 'entrega', label: 'Entrega' },
  { name: 'pagamento', label: 'Pagamento' },
] as const;
type TabName = (typeof TABS)[number]['name'];

/** Valor ausente ou desconhecido cai em Dados. */
const tab = computed<TabName>({
  get: () =>
    props.id === undefined
      ? 'dados'
      : (TABS.find((entry) => entry.name === route.query.aba)?.name ?? 'dados'),
  set: (aba) => void router.replace({ query: { ...route.query, aba } }),
});

const operation = props.id === undefined ? null : useUnitOperation(props.id);

onMounted(() => {
  void load();
  void operation?.load();
});

async function submit() {
  if (await save()) await router.push('/loja/unidades');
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

    <template v-if="operation">
      <q-banner v-if="operation.notice.value" class="bg-orange-1 q-mb-md" role="alert">
        {{ operation.notice.value }}
      </q-banner>
      <q-banner v-if="operation.error.value" class="bg-red-1 text-negative q-mb-md" role="alert">
        {{ operation.error.value }}
        <template #action>
          <q-btn flat label="Recarregar" @click="operation.load" />
        </template>
      </q-banner>
      <q-banner v-if="operation.success.value" class="bg-green-1 q-mb-md" role="status">
        {{ operation.success.value }}
      </q-banner>
      <q-tabs v-model="tab" align="left" outside-arrows mobile-arrows>
        <q-tab v-for="entry in TABS" :key="entry.name" :name="entry.name" :label="entry.label" />
      </q-tabs>
      <q-separator />
    </template>

    <q-tab-panels v-model="tab" keep-alive>
      <q-tab-panel name="dados">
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
            <q-btn flat label="Cancelar" to="/loja/unidades" />
          </div>
        </q-form>
      </q-tab-panel>
      <template v-if="operation && id">
        <q-tab-panel name="horarios"><ShiftsTab :unit-id="id" :state="operation" /></q-tab-panel>
        <q-tab-panel name="entrega"><DeliveryTab :unit-id="id" :state="operation" /></q-tab-panel>
        <q-tab-panel name="pagamento"><PaymentTab :unit-id="id" :state="operation" /></q-tab-panel>
      </template>
    </q-tab-panels>
  </q-page>
</template>
