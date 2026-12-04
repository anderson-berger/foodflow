<script setup lang="ts">
import type { Neighborhood } from '@foodflow/contracts';
import { reactive, ref, watch } from 'vue';
import { api } from '../../../boot/api';
import { parseReais } from '../../pizza-catalog/money';
import {
  AUTO_CANCEL_OPTIONS,
  movedIds,
  neighborhoodError,
  toNeighborhoodForm,
  type NeighborhoodForm,
} from '../settings-form';
import type { UnitOperationState } from '../useUnitOperation';

const props = defineProps<{ unitId: string; state: UnitOperationState }>();
const { operation, form, saving, error, canManage, save, saveSettings } = props.state;

const MODES = [
  { value: 'fixed', label: 'Taxa fixa' },
  { value: 'neighborhoods', label: 'Por bairro' },
  { value: 'off', label: 'Sem entrega' },
];

/** O que está sendo editado em cada bairro, pelo id. Recarrega quando os gravados mudam. */
const rows = reactive<Record<string, NeighborhoodForm>>({});
watch(
  () => operation.value?.neighborhoods,
  (list) => {
    for (const key of Object.keys(rows)) delete rows[key];
    for (const row of list ?? []) rows[row.id] = toNeighborhoodForm(row);
  },
  { immediate: true },
);

const created = reactive({ name: '', fee: '' });
const formError = ref<string | null>(null);

/** Valida no navegador antes de ir à API; true: pode seguir. */
function valid(input: Pick<NeighborhoodForm, 'name' | 'fee'>): boolean {
  const message = neighborhoodError(input);
  formError.value = message === null ? null : `${message}.`;
  return message === null;
}

async function saveRow(row: Neighborhood) {
  const edited = rows[row.id];
  if (!edited || !valid(edited)) return;
  await save(() =>
    api.updateNeighborhood(props.unitId, row.id, {
      version: row.version,
      name: edited.name.trim(),
      feeCents: parseReais(edited.fee) ?? 0,
      active: edited.active,
    }),
  );
}

async function addRow() {
  if (!valid(created)) return;
  const done = await save(() =>
    api.createNeighborhood(props.unitId, {
      name: created.name.trim(),
      feeCents: parseReais(created.fee) ?? 0,
    }),
  );
  if (done) Object.assign(created, { name: '', fee: '' });
}

async function move(index: number, by: -1 | 1) {
  const ids = movedIds(operation.value?.neighborhoods ?? [], index, by);
  if (ids) await save(() => api.reorderNeighborhoods(props.unitId, ids));
}

async function submit() {
  formError.value = null;
  await saveSettings();
}
</script>

<template>
  <div>
    <q-banner v-if="formError && !error" class="bg-red-1 text-negative q-mb-md" role="alert">
      {{ formError }}
    </q-banner>

    <q-form class="column q-gutter-y-md" style="max-width: 640px" @submit="submit">
      <section>
        <h2 class="text-subtitle1 q-mt-none q-mb-sm">Entrega</h2>
        <q-option-group
          v-model="form.deliveryMode"
          :options="MODES"
          :disable="!canManage"
          aria-label="Modo de entrega"
        />
        <q-input
          v-if="form.deliveryMode === 'fixed'"
          v-model="form.deliveryFee"
          label="Taxa de entrega (R$)"
          inputmode="decimal"
          :disable="!canManage"
        />
        <div v-if="form.deliveryMode !== 'off'" class="row q-gutter-sm q-mt-sm">
          <q-input
            v-model="form.deliveryMin"
            label="Entrega: de (min)"
            inputmode="numeric"
            :disable="!canManage"
          />
          <q-input
            v-model="form.deliveryMax"
            label="Entrega: até (min)"
            inputmode="numeric"
            :disable="!canManage"
          />
        </div>
      </section>

      <section>
        <h2 class="text-subtitle1 q-mt-none q-mb-sm">Retirada</h2>
        <q-toggle v-model="form.pickupEnabled" label="Retirada no balcão" :disable="!canManage" />
        <div v-if="form.pickupEnabled" class="row q-gutter-sm">
          <q-input
            v-model="form.pickupMin"
            label="Retirada: de (min)"
            inputmode="numeric"
            :disable="!canManage"
          />
          <q-input
            v-model="form.pickupMax"
            label="Retirada: até (min)"
            inputmode="numeric"
            :disable="!canManage"
          />
        </div>
      </section>

      <q-input
        v-model="form.minOrder"
        label="Pedido mínimo (R$)"
        hint="0,00 = sem mínimo"
        inputmode="decimal"
        :disable="!canManage"
      />

      <q-select
        v-model="form.autoCancelMinutes"
        :options="AUTO_CANCEL_OPTIONS"
        emit-value
        map-options
        label="Cancelar pedido sem resposta"
        hint="Pedido que ficar em Novos esse tempo é cancelado sozinho."
        :disable="!canManage"
      />

      <div v-if="canManage" class="row">
        <q-btn type="submit" color="primary" label="Salvar" :loading="saving" />
      </div>
    </q-form>

    <section class="q-mt-lg" style="max-width: 640px">
      <h2 class="text-subtitle1 q-mt-none q-mb-sm">Bairros</h2>
      <p class="text-caption">Cada bairro tem o seu Salvar. Bairro nunca se apaga: desative.</p>
      <p v-if="operation?.neighborhoods.length === 0" class="text-caption">
        Nenhum bairro cadastrado.
      </p>
      <q-list v-else bordered separator>
        <q-item v-for="(row, index) in operation?.neighborhoods" :key="row.id">
          <q-item-section v-if="rows[row.id]">
            <div class="row items-center q-gutter-sm">
              <q-input
                v-model="rows[row.id]!.name"
                dense
                outlined
                :aria-label="`Nome do bairro ${row.name}`"
                :disable="!canManage"
                class="col"
              />
              <q-input
                v-model="rows[row.id]!.fee"
                dense
                outlined
                prefix="R$"
                inputmode="decimal"
                :aria-label="`Taxa do bairro ${row.name}`"
                :disable="!canManage"
                style="width: 7rem"
              />
              <q-toggle
                v-model="rows[row.id]!.active"
                label="Ativo"
                :aria-label="`${row.name}: ativo`"
                :disable="!canManage"
              />
              <template v-if="canManage">
                <q-btn
                  flat
                  dense
                  label="Salvar"
                  :aria-label="`Salvar ${row.name}`"
                  :disable="saving"
                  @click="saveRow(row)"
                />
                <q-btn
                  flat
                  round
                  dense
                  icon="arrow_upward"
                  :aria-label="`Subir ${row.name}`"
                  :disable="saving || index === 0"
                  @click="move(index, -1)"
                />
                <q-btn
                  flat
                  round
                  dense
                  icon="arrow_downward"
                  :aria-label="`Descer ${row.name}`"
                  :disable="saving || index === (operation?.neighborhoods.length ?? 0) - 1"
                  @click="move(index, 1)"
                />
              </template>
            </div>
          </q-item-section>
        </q-item>
      </q-list>

      <form v-if="canManage" class="row items-center q-gutter-sm q-mt-sm" @submit.prevent="addRow">
        <q-input v-model="created.name" dense outlined label="Novo bairro" class="col" />
        <q-input
          v-model="created.fee"
          dense
          outlined
          label="Taxa"
          prefix="R$"
          inputmode="decimal"
          style="width: 8rem"
        />
        <q-btn type="submit" color="primary" label="Adicionar bairro" :disable="saving" />
      </form>
    </section>
  </div>
</template>
