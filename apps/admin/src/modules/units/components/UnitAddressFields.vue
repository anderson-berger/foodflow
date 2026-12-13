<script setup lang="ts">
// Endereço da loja: CEP, campos e o pino no mapa (spec 023; decisão 198).
// O CEP preenche rua, bairro, cidade e UF, e todos continuam editáveis. Se o serviço de CEP
// cair, o dono digita tudo à mão. O mapa só carrega quando a tela é aberta.
import { ApiError } from '@foodflow/api-client';
import { computed, defineAsyncComponent, ref } from 'vue';
import FfButton from '../../../components/ui/FfButton.vue';
import FfField from '../../../components/ui/FfField.vue';
import { api } from '../../../boot/api';
import { applyCepResult, canGeocode, type AddressForm } from '../address-form';

const FfMapPin = defineAsyncComponent(() => import('../../../components/map/FfMapPin.vue'));

const props = defineProps<{
  /** Erros por campo, com o caminho da API (`address.street`). */
  errors: Partial<Record<string, string>>;
  disable?: boolean;
  /** O texto antigo, de quando o endereço era uma linha só. */
  legacyLine?: string | null;
}>();
const form = defineModel<AddressForm>({ required: true });

type Status = 'idle' | 'searching' | 'not_found' | 'unavailable';
const status = ref<Status>('idle');
const geocoding = ref(false);
const numberInput = ref<{ focus: () => void } | null>(null);
/** Campos que vieram do CEP; ganham uma dica até o dono mexer neles. */
const fromCep = ref<Set<string>>(new Set());
/** Onde o mapa abre quando não há pino: o que a localização do endereço devolveu. */
const mapCenter = ref<AddressForm['location']>(null);

const cepReady = computed(() => /^\d{8}$/.test(form.value.postalCode));
const showLegacy = computed(
  () =>
    props.legacyLine &&
    [form.value.postalCode, form.value.street, form.value.number].every((v) => v === ''),
);

const fieldError = (name: string) => props.errors[`address.${name}`];
const help = (name: string) => (fromCep.value.has(name) ? 'Veio do CEP. Pode corrigir.' : '');

function edited(name: keyof AddressForm) {
  fromCep.value.delete(name);
}

async function search() {
  if (!cepReady.value || status.value === 'searching') return;
  status.value = 'searching';
  try {
    const result = await api.lookupCep(form.value.postalCode);
    const applied = applyCepResult(form.value, result);
    form.value = applied.form;
    fromCep.value = new Set(applied.filled);
    status.value = 'idle';
    if (result.location === null) await geocode();
    // Com a rua e o bairro certos, só falta o número.
    numberInput.value?.focus();
  } catch (err) {
    status.value =
      err instanceof ApiError && err.code === 'cep_not_found' ? 'not_found' : 'unavailable';
  }
}

/** Sem ponto vindo do CEP, localiza rua, número e cidade; sem resultado, o mapa fica no Brasil. */
async function geocode() {
  const current = form.value;
  if (current.location !== null || geocoding.value || !canGeocode(current)) return;
  geocoding.value = true;
  try {
    const { location } = await api.locate({
      street: current.street.trim(),
      number: current.number.trim(),
      city: current.city.trim(),
      state: current.state.trim().toUpperCase(),
    });
    if (location !== null && form.value.location === null) form.value = { ...form.value, location };
    mapCenter.value = location;
  } catch {
    // Sem localização, o dono põe o pino à mão.
  } finally {
    geocoding.value = false;
  }
}
</script>

<template>
  <div class="address">
    <p v-if="showLegacy" class="address__legacy" role="status">
      <strong>Endereço atual:</strong> {{ legacyLine }}
      <br />
      Preencha pelo CEP para trocar por um endereço completo, com o ponto no mapa.
    </p>

    <div class="address__cep">
      <FfField label="CEP" :error="fieldError('postalCode')" help="Só os 8 números.">
        <template #default="{ id }">
          <q-input
            :model-value="form.postalCode"
            :for="id"
            inputmode="numeric"
            mask="#####-###"
            unmasked-value
            outlined
            :disable="disable"
            :error="fieldError('postalCode') !== undefined"
            hide-bottom-space
            @update:model-value="form = { ...form, postalCode: String($event ?? '') }"
            @keyup.enter.prevent="search"
          />
        </template>
      </FfField>
      <FfButton
        variant="secondary"
        label="Buscar endereço"
        icon="search"
        :loading="status === 'searching'"
        :disable="disable || !cepReady"
        @click="search"
      />
    </div>
    <p v-if="status === 'not_found'" class="address__status" role="status">
      CEP não encontrado. Confira os números ou preencha o endereço à mão.
    </p>
    <p v-else-if="status === 'unavailable'" class="address__status" role="status">
      Não deu para consultar o CEP agora. Preencha à mão.
    </p>

    <div class="address__grid">
      <div class="address__wide">
        <FfField
          v-model="form.street"
          label="Rua"
          :disable="disable"
          :error="fieldError('street')"
          :help="help('street')"
          @update:model-value="edited('street')"
        />
      </div>
      <FfField label="Número" :error="fieldError('number')">
        <template #default="{ id }">
          <q-input
            ref="numberInput"
            v-model="form.number"
            :for="id"
            inputmode="numeric"
            outlined
            :disable="disable"
            :error="fieldError('number') !== undefined"
            hide-bottom-space
            @blur="geocode"
          />
        </template>
      </FfField>
      <FfField
        v-model="form.complement"
        label="Complemento"
        :disable="disable"
        :error="fieldError('complement')"
      />
      <FfField
        v-model="form.district"
        label="Bairro"
        :disable="disable"
        :error="fieldError('district')"
        :help="help('district')"
        @update:model-value="edited('district')"
      />
      <FfField
        v-model="form.city"
        label="Cidade"
        :disable="disable"
        :error="fieldError('city')"
        :help="help('city')"
        @update:model-value="edited('city')"
      />
      <FfField label="UF" :error="fieldError('state')" :help="help('state')">
        <template #default="{ id }">
          <q-input
            :model-value="form.state"
            :for="id"
            maxlength="2"
            outlined
            :disable="disable"
            :error="fieldError('state') !== undefined"
            hide-bottom-space
            @update:model-value="
              form = { ...form, state: String($event ?? '').toUpperCase() };
              edited('state');
            "
          />
        </template>
      </FfField>
    </div>

    <FfMapPin v-model="form.location" :center="mapCenter" :disable="disable" />
  </div>
</template>

<style scoped>
.address {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.address__legacy {
  margin: 0;
  padding: 12px 14px;
  font-size: 14px;
  line-height: 1.45;
  background: var(--ff-neutral-soft);
  border-radius: var(--ff-radius-option);
}

.address__cep {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 12px;
}

.address__cep :deep(.ff-field) {
  flex: 0 1 200px;
}

.address__status {
  margin: 0;
  font-size: 14px;
  color: var(--ff-text-secondary);
}

.address__grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}

.address__wide {
  grid-column: 1 / -1;
}

@media (min-width: 600px) {
  .address__grid {
    grid-template-columns: repeat(6, minmax(0, 1fr));
  }

  .address__wide {
    grid-column: span 4;
  }

  .address__grid > :nth-child(2) {
    grid-column: span 2;
  }

  .address__grid > :nth-child(3),
  .address__grid > :nth-child(4) {
    grid-column: span 3;
  }

  .address__grid > :nth-child(5) {
    grid-column: span 4;
  }

  .address__grid > :nth-child(6) {
    grid-column: span 2;
  }
}
</style>
