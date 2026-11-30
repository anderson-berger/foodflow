<script setup lang="ts">
import type { PriceTier } from '@foodflow/contracts';
import { computed, ref, watch } from 'vue';
import { api } from '../../../boot/api';
import {
  cellError,
  keepTyped,
  matrixColumns,
  nameError,
  newPriceRowInput,
  priceRowChanges,
  syncRows,
  toPriceRow,
  type EditedRow,
  type PriceRow,
} from '../price-matrix';
import type { PizzaCatalogState } from '../usePizzaCatalog';

const props = defineProps<{ state: PizzaCatalogState }>();
const { catalog, saving, canManage, save } = props.state;

const columns = computed(() => (catalog.value ? matrixColumns(catalog.value) : []));
const rows = ref<Record<string, EditedRow>>({});
const draft = ref<PriceRow>(toPriceRow(null, []));

watch(
  catalog,
  (current) => {
    if (!current) return;
    rows.value = syncRows(rows.value, current.tiers, columns.value);
    draft.value = keepTyped(draft.value, toPriceRow(null, columns.value));
  },
  { immediate: true },
);

/** Cada faixa com a linha que está sendo editada. */
const lines = computed(() =>
  (catalog.value?.tiers ?? []).flatMap((tier) => {
    const edited = rows.value[tier.id];
    if (!edited) return [];
    const changes = priceRowChanges(tier, edited.row, columns.value);
    return [{ tier, row: edited.row, changes }];
  }),
);

const draftInput = computed(() => newPriceRowInput(draft.value, columns.value));

/** Vazia, a linha de criação não mostra erro: ainda não há nada para corrigir. */
const draftTouched = computed(
  () => draft.value.name !== '' || Object.values(draft.value.cells).some((text) => text !== ''),
);

async function update(tier: PriceTier, changes: NonNullable<ReturnType<typeof priceRowChanges>>) {
  await save(() => api.updatePriceTier(tier.id, { version: tier.version, ...changes }));
}

async function create() {
  const input = draftInput.value;
  if (!input) return;
  const sort = Math.max(0, ...(catalog.value?.tiers ?? []).map((tier) => tier.sort)) + 10;
  if (await save(() => api.createPriceTier({ ...input, sort }))) {
    draft.value = toPriceRow(null, columns.value);
  }
}
</script>

<template>
  <p v-if="columns.length === 0">Ative um tamanho para preencher os preços.</p>
  <template v-else>
    <p>Os valores valem para todos os sabores da faixa. Tamanhos inativos não aparecem.</p>

    <!-- A tabela rola dentro do próprio contêiner, sem rolar a página. -->
    <q-markup-table flat bordered>
      <thead>
        <tr>
          <th class="text-left">Faixa</th>
          <th v-for="size in columns" :key="size.id" class="text-left">
            {{ size.name }}
            <div v-if="size.diameterCm !== null" class="text-caption">{{ size.diameterCm }} cm</div>
          </th>
          <th v-if="canManage" aria-label="Ações"></th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="{ tier, row, changes } in lines" :key="tier.id">
          <td>
            <q-input
              v-model="row.name"
              dense
              style="min-width: 160px"
              :aria-label="`Nome da faixa ${tier.name}`"
              :readonly="!canManage"
              :error="nameError(row.name) !== null"
              :error-message="nameError(row.name) ?? ''"
              hide-bottom-space
            />
          </td>
          <td v-for="size in columns" :key="size.id">
            <q-input
              v-model="row.cells[size.id]"
              dense
              prefix="R$"
              inputmode="decimal"
              style="min-width: 110px"
              :aria-label="`${tier.name}, ${size.name}`"
              :readonly="!canManage"
              :error="canManage && cellError(row.cells[size.id] ?? '') !== null"
              error-message="Valor inválido"
              hide-bottom-space
            />
          </td>
          <td v-if="canManage">
            <q-btn
              flat
              color="primary"
              label="Salvar"
              :aria-label="`Salvar ${tier.name}`"
              :disable="!changes || saving"
              @click="changes && update(tier, changes)"
            />
          </td>
        </tr>
        <tr v-if="canManage">
          <td>
            <q-input
              v-model="draft.name"
              dense
              placeholder="Nova faixa"
              aria-label="Nome da nova faixa"
              :error="draftTouched && nameError(draft.name) !== null"
              :error-message="nameError(draft.name) ?? ''"
              hide-bottom-space
            />
          </td>
          <td v-for="size in columns" :key="size.id">
            <q-input
              v-model="draft.cells[size.id]"
              dense
              prefix="R$"
              inputmode="decimal"
              :aria-label="`Nova faixa, ${size.name}`"
              :error="draftTouched && cellError(draft.cells[size.id] ?? '') !== null"
              error-message="Valor inválido"
              hide-bottom-space
            />
          </td>
          <td>
            <q-btn color="primary" label="Criar" :disable="!draftInput || saving" @click="create" />
          </td>
        </tr>
      </tbody>
    </q-markup-table>
  </template>
</template>
