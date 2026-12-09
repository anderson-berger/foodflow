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
import EmptyState from '../../../components/EmptyState.vue';
import FfButton from '../../../components/ui/FfButton.vue';
import FfCard from '../../../components/ui/FfCard.vue';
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
  <EmptyState
    v-if="columns.length === 0"
    icon="payments"
    title="Ative um tamanho para preencher os preços"
    text="Os preços de cada faixa são por tamanho."
  />
  <FfCard
    v-else
    flush
    title="Preços por faixa"
    description="Os valores valem para todos os sabores da faixa. Tamanhos inativos não aparecem."
  >
    <table class="matrix">
      <thead>
        <tr>
          <th>Faixa</th>
          <th v-for="size in columns" :key="size.id">
            {{ size.name }}
            <div v-if="size.diameterCm !== null" class="matrix__size">{{ size.diameterCm }} cm</div>
          </th>
          <th v-if="canManage"><span class="sr-only">Ações</span></th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="{ tier, row, changes } in lines" :key="tier.id">
          <td data-label="Faixa">
            <q-input
              v-model="row.name"
              dense
              outlined
              class="matrix__name"
              :aria-label="`Nome da faixa ${tier.name}`"
              :readonly="!canManage"
              :error="nameError(row.name) !== null"
              :error-message="nameError(row.name) ?? ''"
              hide-bottom-space
            />
          </td>
          <td v-for="size in columns" :key="size.id" :data-label="size.name">
            <q-input
              v-model="row.cells[size.id]"
              dense
              outlined
              prefix="R$"
              inputmode="decimal"
              class="matrix__cell"
              :aria-label="`${tier.name}, ${size.name}`"
              :readonly="!canManage"
              :error="canManage && cellError(row.cells[size.id] ?? '') !== null"
              error-message="Valor inválido"
              hide-bottom-space
            />
          </td>
          <td v-if="canManage">
            <FfButton
              variant="tonal"
              label="Salvar"
              :aria-label="`Salvar ${tier.name}`"
              :disable="!changes || saving"
              @click="changes && update(tier, changes)"
            />
          </td>
        </tr>
        <tr v-if="canManage">
          <td data-label="Nova faixa">
            <q-input
              v-model="draft.name"
              dense
              outlined
              placeholder="Nova faixa"
              class="matrix__name"
              aria-label="Nome da nova faixa"
              :error="draftTouched && nameError(draft.name) !== null"
              :error-message="nameError(draft.name) ?? ''"
              hide-bottom-space
            />
          </td>
          <td v-for="size in columns" :key="size.id" :data-label="size.name">
            <q-input
              v-model="draft.cells[size.id]"
              dense
              outlined
              prefix="R$"
              inputmode="decimal"
              class="matrix__cell"
              :aria-label="`Nova faixa, ${size.name}`"
              :error="draftTouched && cellError(draft.cells[size.id] ?? '') !== null"
              error-message="Valor inválido"
              hide-bottom-space
            />
          </td>
          <td>
            <FfButton label="Criar" :disable="!draftInput || saving" @click="create" />
          </td>
        </tr>
      </tbody>
    </table>
  </FfCard>
</template>

<style scoped>
.matrix {
  width: 100%;
  border-collapse: collapse;
}

.matrix th {
  padding: 10px 8px;
  font-size: 13px;
  font-weight: 600;
  color: var(--ff-text-secondary);
  text-align: left;
}

.matrix td {
  padding: 10px 8px;
  vertical-align: top;
  border-top: 1px solid var(--ff-divider);
}

.matrix th:first-child,
.matrix td:first-child {
  padding-left: 28px;
}

.matrix th:last-child,
.matrix td:last-child {
  padding-right: 28px;
  text-align: right;
}

.matrix__size {
  font-weight: 400;
  color: var(--ff-text-3);
}

.matrix__cell {
  min-width: 110px;
}

.matrix__name {
  min-width: 160px;
}

.matrix__tools {
  display: flex;
  gap: 8px;
  align-items: center;
  justify-content: flex-end;
}

.matrix :deep(.q-field--outlined .q-field__control) {
  background: var(--ff-surface);
  border-radius: var(--ff-radius-field);
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
}

/* No celular, cada linha vira um bloco: os preços um embaixo do outro. */
@media (max-width: 599px) {
  .matrix thead {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip: rect(0 0 0 0);
  }

  .matrix,
  .matrix tbody,
  .matrix tr,
  .matrix td {
    display: block;
  }

  .matrix tr {
    padding: 14px 18px;
    border-top: 1px solid var(--ff-divider);
  }

  .matrix td,
  .matrix td:first-child,
  .matrix td:last-child {
    padding: 4px 0;
    text-align: left;
    border-top: 0;
  }

  .matrix td[data-label]::before {
    display: block;
    margin-bottom: 2px;
    font-size: 13px;
    font-weight: 600;
    color: var(--ff-text-secondary);
    content: attr(data-label);
  }

  .matrix__tools {
    justify-content: flex-start;
  }
}
</style>
