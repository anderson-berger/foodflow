<script setup lang="ts">
import type { CreateTenantResult } from '@foodflow/contracts';
import { computed, onMounted, ref, watch } from 'vue';
import { api } from '../boot/api';
import InviteBox from '../components/InviteBox.vue';
import { errorMessage } from '../errors';
import { suggestSlug } from '../tenants/slug';
import { storeAddress, storeDomain, FALLBACK_STORE_DOMAIN } from '../tenants/store-address';
import {
  apiFieldErrors,
  emptyForm,
  validateNewTenant,
  type FieldErrors,
} from '../tenants/tenant-form';

const form = ref(emptyForm());
const errors = ref<FieldErrors>({});
const failure = ref<string | null>(null);
const sending = ref(false);
/** O slug sugerido acompanha o nome até o operador editar o campo. */
const slugEdited = ref(false);
const domain = ref(FALLBACK_STORE_DOMAIN);
/** O resultado (e o link) fica só nesta variável. */
const created = ref<CreateTenantResult | null>(null);

const address = computed(() => storeAddress(form.value.slug, domain.value));

watch(
  () => form.value.name,
  (name) => {
    if (!slugEdited.value) form.value.slug = suggestSlug(name);
  },
);

onMounted(async () => {
  try {
    // Um restaurante basta para saber o domínio da loja.
    domain.value = storeDomain((await api.listTenants({ pageSize: 1 })).items);
  } catch {
    // Fica o domínio padrão; a lista mostra o erro de verdade.
  }
});

function editSlug(value: string | number | null) {
  slugEdited.value = true;
  form.value.slug = String(value ?? '').toLowerCase();
}

async function submit() {
  failure.value = null;
  const checked = validateNewTenant(form.value);
  errors.value = checked.ok ? {} : checked.errors;
  if (!checked.ok) return;
  sending.value = true;
  try {
    created.value = await api.createTenant(checked.value);
  } catch (error) {
    const fields = apiFieldErrors(error);
    errors.value = fields;
    if (Object.keys(fields).length === 0) failure.value = errorMessage(error);
  } finally {
    sending.value = false;
  }
}

function again() {
  created.value = null;
  form.value = emptyForm();
  slugEdited.value = false;
  errors.value = {};
}
</script>

<template>
  <q-page class="q-pa-md">
    <div class="page-narrow">
      <template v-if="created">
        <h1 class="text-h5 q-mt-none">Restaurante cadastrado</h1>
        <p class="text-body1">
          <strong>{{ created.tenant.name }}</strong> já tem a loja em
          <a :href="created.tenant.storeUrl" target="_blank" rel="noopener" class="wrap">{{
            created.tenant.storeUrl
          }}</a>.
        </p>
        <InviteBox
          v-if="created.invite"
          :invite="created.invite"
          :owner-name="form.ownerName"
          class="q-mb-md"
        />
        <q-banner v-else class="bg-blue-1 q-mb-md" data-test="no-invite">
          O dono já tem acesso. Ele entra com a senha de sempre.
        </q-banner>
        <div class="q-gutter-sm">
          <q-btn
            color="primary"
            label="Ver restaurante"
            :to="`/restaurantes/${created.tenant.id}`"
          />
          <q-btn outline color="primary" label="Cadastrar outro" @click="again" />
          <q-btn flat color="primary" label="Voltar à lista" to="/restaurantes" />
        </div>
      </template>

      <template v-else>
        <h1 class="text-h5 q-mt-none">Novo restaurante</h1>
        <q-banner v-if="failure" class="bg-red-1 text-negative q-mb-md" role="alert">
          {{ failure }}
        </q-banner>
        <q-form class="column q-gutter-y-md" greedy @submit="submit">
          <q-input
            v-model="form.name"
            outlined
            label="Nome do restaurante"
            :error="!!errors.name"
            :error-message="errors.name"
            data-test="name"
          />
          <q-input
            :model-value="form.slug"
            outlined
            label="Endereço (slug)"
            :error="!!errors.slug"
            :error-message="errors.slug"
            @update:model-value="editSlug"
          >
            <template #hint>
              <span class="wrap" data-test="address">{{ address }}</span>
            </template>
          </q-input>
          <q-input
            v-model="form.plan"
            outlined
            label="Plano"
            :error="!!errors.plan"
            :error-message="errors.plan"
          />
          <div>
            <div class="text-caption text-grey-8 q-mb-xs">Modelo da loja</div>
            <q-btn-toggle
              v-model="form.storeModel"
              no-caps
              unelevated
              toggle-color="primary"
              color="grey-3"
              text-color="grey-9"
              :options="[
                { label: 'Standard', value: 'standard' },
                { label: 'Custom', value: 'custom' },
              ]"
            />
          </div>
          <q-input
            v-model="form.notes"
            outlined
            type="textarea"
            autogrow
            label="Observações"
            :error="!!errors.notes"
            :error-message="errors.notes"
          />
          <q-separator />
          <div class="text-subtitle1">Dono</div>
          <q-input
            v-model="form.ownerName"
            outlined
            label="Nome do dono"
            :error="!!errors.ownerName"
            :error-message="errors.ownerName"
          />
          <q-input
            v-model="form.ownerEmail"
            outlined
            type="email"
            label="E-mail do dono"
            :error="!!errors.ownerEmail"
            :error-message="errors.ownerEmail"
          />
          <div class="q-gutter-sm">
            <q-btn
              type="submit"
              color="primary"
              label="Cadastrar"
              :loading="sending"
              data-test="submit"
            />
            <q-btn flat color="primary" label="Cancelar" to="/restaurantes" />
          </div>
        </q-form>
      </template>
    </div>
  </q-page>
</template>
