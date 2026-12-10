<script setup lang="ts">
import type { OptionItem, StaffOptionGroup } from '@foodflow/contracts';
import { computed, nextTick, reactive, ref, shallowRef, watch } from 'vue';
import { api } from '../../../boot/api';
import {
  groupChanges,
  groupFormErrors,
  groupRuleText,
  toCreateGroup,
  toGroupForm,
} from '../option-groups';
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
import FfField from '../../../components/ui/FfField.vue';
import FfNotice from '../../../components/ui/FfNotice.vue';
import FfSwitchRow from '../../../components/ui/FfSwitchRow.vue';
import type { PizzaCatalogState } from '../usePizzaCatalog';

/** O nome de uma opção aceita mais letras que o de uma faixa. */
const ITEM_NAME_MAX = 60;

const props = defineProps<{ state: PizzaCatalogState }>();
const { catalog, saving, error, notice, canManage, save } = props.state;

const columns = computed(() => (catalog.value ? matrixColumns(catalog.value) : []));
/** As linhas das opções de todos os grupos, por id. */
const rows = ref<Record<string, EditedRow>>({});
/** A linha de nova opção de cada grupo. */
const drafts = ref<Record<string, PriceRow>>({});

watch(
  catalog,
  (current) => {
    if (!current) return;
    const items = current.optionGroups.flatMap((group) => group.items);
    rows.value = syncRows(rows.value, items, columns.value);
    const empty = toPriceRow(null, columns.value);
    drafts.value = Object.fromEntries(
      current.optionGroups.map((group) => [
        group.id,
        keepTyped(drafts.value[group.id] ?? empty, empty),
      ]),
    );
  },
  { immediate: true },
);

/** Cada grupo com as linhas e o que cada uma teria a gravar. */
const cards = computed(() =>
  (catalog.value?.optionGroups ?? []).flatMap((group) => {
    const draft = drafts.value[group.id];
    if (!draft) return [];
    const lines = group.items.flatMap((item) => {
      const edited = rows.value[item.id];
      if (!edited) return [];
      const changes = priceRowChanges(item, edited.row, columns.value, ITEM_NAME_MAX);
      return [{ item, row: edited.row, changes }];
    });
    const draftInput = newPriceRowInput(draft, columns.value, ITEM_NAME_MAX);
    // Vazia, a linha de criação não mostra erro: ainda não há nada para corrigir.
    const draftTouched =
      draft.name !== '' || Object.values(draft.cells).some((text) => text !== '');
    return [{ group, lines, draft, draftInput, draftTouched }];
  }),
);

type Changes = NonNullable<ReturnType<typeof priceRowChanges>>;

const updateItem = (item: OptionItem, changes: Changes) =>
  save(() => api.updateOptionItem(item.id, { version: item.version, ...changes }));

async function setItemActive(item: OptionItem, active: boolean) {
  const typed = rows.value[item.id]?.row;
  if (!(await save(() => api.updateOptionItem(item.id, { version: item.version, active })))) return;
  await nextTick();
  // A versão mudou só por causa do toggle: o que estava digitado continua valendo.
  const current = rows.value[item.id];
  if (typed && current) current.row = keepTyped(typed, current.row);
}

async function createItem(group: StaffOptionGroup, draft: PriceRow) {
  const input = newPriceRowInput(draft, columns.value, ITEM_NAME_MAX);
  if (!input) return;
  const sort = Math.max(0, ...group.items.map((item) => item.sort)) + 10;
  if (await save(() => api.createOptionItem(group.id, { ...input, sort }))) {
    drafts.value[group.id] = toPriceRow(null, columns.value);
  }
}

const setGroupActive = (group: StaffOptionGroup, active: boolean) =>
  save(() => api.updateOptionGroup(group.id, { version: group.version, active }));

const open = ref(false);
/** null: o diálogo está criando. */
const editing = shallowRef<StaffOptionGroup | null>(null);
const form = reactive(toGroupForm());
/** Os erros só aparecem depois da primeira tentativa de salvar. */
const submitted = ref(false);
const errors = computed(() => (submitted.value ? groupFormErrors(form) : {}));

function fill(group?: StaffOptionGroup) {
  editing.value = group ?? null;
  submitted.value = false;
  Object.assign(form, toGroupForm(group, catalog.value?.optionGroups));
}

function openDialog(group?: StaffOptionGroup) {
  // Um aviso de uma ação anterior não é deste diálogo.
  error.value = null;
  notice.value = null;
  fill(group);
  open.value = true;
}

async function submit() {
  submitted.value = true;
  if (Object.keys(groupFormErrors(form)).length > 0) return;
  const original = editing.value;
  if (!original) {
    if (await save(() => api.createOptionGroup(toCreateGroup(form)))) open.value = false;
    return;
  }
  const changes = groupChanges(original, form);
  if (!changes || (await save(() => api.updateOptionGroup(original.id, changes)))) {
    open.value = false;
    return;
  }
  // Depois de um conflito, o formulário passa a mostrar o que está gravado.
  const current = catalog.value?.optionGroups.find((group) => group.id === original.id);
  if (current && current.version !== original.version) fill(current);
}
</script>

<template>
  <header class="options__head">
    <h2 class="options__head-title">Grupos</h2>
    <div v-if="canManage" class="options__head-action">
      <FfButton icon="add" label="Novo grupo" @click="openDialog()" />
    </div>
  </header>

  <EmptyState
    v-if="cards.length === 0"
    icon="tune"
    title="Nenhum grupo cadastrado"
    text="Crie um grupo, como Borda ou Adicionais, para pôr as opções."
  />
  <FfCard
    v-for="{ group, lines, draft, draftInput, draftTouched } in cards"
    :key="group.id"
    flush
    :title="group.name"
    :description="`${groupRuleText(group.minSelect, group.maxSelect)}${group.allowPerFraction ? ' · Vale por fração' : ''}`"
    :data-group="group.name"
  >
    <template #actions>
      <div class="options__tools">
        <q-toggle
          :model-value="group.active"
          color="primary"
          label="Ativo"
          :aria-label="`Grupo ${group.name}: ativo`"
          :disable="!canManage || saving"
          @update:model-value="(active: boolean) => setGroupActive(group, active)"
        />
        <FfButton
          v-if="canManage"
          variant="text"
          icon="edit"
          icon-only
          :aria-label="`Editar o grupo ${group.name}`"
          @click="openDialog(group)"
        />
      </div>
    </template>

    <p v-if="columns.length === 0" class="options__empty">
      Ative um tamanho para preencher os preços.
    </p>
    <table v-else class="matrix">
      <thead>
        <tr>
          <th>Opção</th>
          <th v-for="size in columns" :key="size.id">
            {{ size.name }}
            <div v-if="size.diameterCm !== null" class="matrix__size">{{ size.diameterCm }} cm</div>
          </th>
          <th><span class="sr-only">Ativo e ações</span></th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="{ item, row, changes } in lines" :key="item.id">
          <td data-label="Opção">
            <q-input
              v-model="row.name"
              dense
              outlined
              class="matrix__name"
              :aria-label="`Nome da opção ${item.name}`"
              :readonly="!canManage"
              :error="nameError(row.name, ITEM_NAME_MAX) !== null"
              :error-message="nameError(row.name, ITEM_NAME_MAX) ?? ''"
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
              :aria-label="`${item.name}, ${size.name}`"
              :readonly="!canManage"
              :error="canManage && cellError(row.cells[size.id] ?? '') !== null"
              error-message="Valor inválido"
              hide-bottom-space
            />
          </td>
          <td>
            <div class="matrix__tools">
              <q-toggle
                :model-value="item.active"
                color="primary"
                label="Ativo"
                :aria-label="`${item.name}: ativo`"
                :disable="!canManage || saving"
                @update:model-value="(active: boolean) => setItemActive(item, active)"
              />
              <FfButton
                v-if="canManage"
                variant="tonal"
                label="Salvar"
                :aria-label="`Salvar ${item.name}`"
                :disable="!changes || saving"
                @click="changes && updateItem(item, changes)"
              />
            </div>
          </td>
        </tr>
        <tr v-if="canManage">
          <td data-label="Nova opção">
            <q-input
              v-model="draft.name"
              dense
              outlined
              placeholder="Nova opção"
              class="matrix__name"
              :aria-label="`Nome da nova opção em ${group.name}`"
              :error="draftTouched && nameError(draft.name, ITEM_NAME_MAX) !== null"
              :error-message="nameError(draft.name, ITEM_NAME_MAX) ?? ''"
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
              :aria-label="`Nova opção em ${group.name}, ${size.name}`"
              :error="draftTouched && cellError(draft.cells[size.id] ?? '') !== null"
              error-message="Valor inválido"
              hide-bottom-space
            />
          </td>
          <td>
            <FfButton
              label="Criar"
              :aria-label="`Criar opção em ${group.name}`"
              :disable="!draftInput || saving"
              @click="createItem(group, draft)"
            />
          </td>
        </tr>
      </tbody>
    </table>
  </FfCard>

  <q-dialog v-model="open">
    <q-card class="dialog-card">
      <q-card-section>
        <h2 class="dialog-card__title">{{ editing ? 'Editar grupo' : 'Novo grupo' }}</h2>
      </q-card-section>
      <q-card-section class="dialog-card__body">
        <!-- Os avisos da página ficam atrás do diálogo: aparecem aqui também. -->
        <FfNotice v-if="notice" tone="attention">{{ notice }}</FfNotice>
        <FfNotice v-if="error" tone="error">{{ error }}</FfNotice>

        <form id="group-form" class="dialog-card__body" @submit.prevent="submit">
          <FfField v-model="form.name" label="Nome" :error="errors.name" />
          <FfField label="Mínimo de escolhas" :error="errors.minSelect">
            <template #default="{ id }">
              <q-input
                v-model.number="form.minSelect"
                :for="id"
                outlined
                inputmode="numeric"
                :error="errors.minSelect !== undefined"
                hide-bottom-space
              />
            </template>
          </FfField>
          <FfField label="Máximo de escolhas" :error="errors.maxSelect">
            <template #default="{ id }">
              <q-input
                v-model.number="form.maxSelect"
                :for="id"
                outlined
                inputmode="numeric"
                :error="errors.maxSelect !== undefined"
                hide-bottom-space
              />
            </template>
          </FfField>
          <FfSwitchRow
            v-model="form.allowPerFraction"
            title="O cliente pode pôr esta opção só em parte da pizza"
          />
          <FfField label="Ordem" :error="errors.sort">
            <template #default="{ id }">
              <q-input
                v-model.number="form.sort"
                :for="id"
                outlined
                inputmode="numeric"
                :error="errors.sort !== undefined"
                hide-bottom-space
              />
            </template>
          </FfField>
          <p class="options__hint">
            Borda: mínimo 1, máximo 1, sem escolha por fração, com uma opção 'Sem borda recheada' de
            preço 0. Adicionais: mínimo 0.
          </p>
        </form>
      </q-card-section>
      <q-card-actions align="right" class="dialog-card__actions">
        <FfButton v-close-popup variant="secondary" label="Cancelar" />
        <FfButton type="submit" form="group-form" label="Salvar" :loading="saving" />
      </q-card-actions>
    </q-card>
  </q-dialog>
</template>

<style scoped>
.options__head {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 16px;
}

.options__head-title {
  margin: 0;
  font-size: 20px;
  font-weight: 700;
}

.options__head-action {
  display: flex;
  gap: 12px;
  align-items: center;
}

.options__tools {
  display: flex;
  gap: 8px;
  align-items: center;
}

.options__empty {
  margin: 0;
  padding: 0 28px;
  color: var(--ff-text-3);
}

.options__hint {
  margin: 0;
  font-size: 13px;
  line-height: 1.45;
  color: var(--ff-text-3);
}

.dialog-card {
  width: min(480px, 92vw);
  border-radius: var(--ff-radius-card);
}

.dialog-card__title {
  margin: 0;
  font-size: 20px;
  font-weight: 700;
}

.dialog-card__body {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.dialog-card__actions {
  gap: 8px;
  padding: 8px 16px 20px;
}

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
