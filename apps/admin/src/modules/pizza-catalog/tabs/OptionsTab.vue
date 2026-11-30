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
  <div v-if="canManage" class="row justify-end q-mb-md">
    <q-btn color="primary" icon="add" label="Novo grupo" @click="openDialog()" />
  </div>

  <p v-if="cards.length === 0">Nenhum grupo cadastrado.</p>
  <q-card
    v-for="{ group, lines, draft, draftInput, draftTouched } in cards"
    :key="group.id"
    flat
    bordered
    class="q-mb-md"
    :class="{ 'inactive-card': !group.active }"
    :data-group="group.name"
  >
    <q-card-section class="row items-center q-gutter-sm">
      <div class="col">
        <div class="text-h6">
          {{ group.name }}
          <q-badge v-if="!group.active" label="Inativo" />
        </div>
        <div class="text-caption">
          {{ groupRuleText(group.minSelect, group.maxSelect) }}
          <template v-if="group.allowPerFraction"> · Vale por fração</template>
        </div>
      </div>
      <q-toggle
        :model-value="group.active"
        label="Ativo"
        :aria-label="`Grupo ${group.name}: ativo`"
        :disable="!canManage || saving"
        @update:model-value="(active: boolean) => setGroupActive(group, active)"
      />
      <q-btn
        v-if="canManage"
        flat
        round
        icon="edit"
        :aria-label="`Editar o grupo ${group.name}`"
        @click="openDialog(group)"
      />
    </q-card-section>

    <q-card-section v-if="columns.length === 0">
      Ative um tamanho para preencher os preços.
    </q-card-section>
    <!-- A tabela rola dentro do próprio contêiner, sem rolar a página. -->
    <q-markup-table v-else flat>
      <thead>
        <tr>
          <th class="text-left">Opção</th>
          <th v-for="size in columns" :key="size.id" class="text-left">
            {{ size.name }}
            <div v-if="size.diameterCm !== null" class="text-caption">{{ size.diameterCm }} cm</div>
          </th>
          <th aria-label="Ativo e ações"></th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="{ item, row, changes } in lines" :key="item.id">
          <td>
            <q-input
              v-model="row.name"
              dense
              style="min-width: 160px"
              :aria-label="`Nome da opção ${item.name}`"
              :readonly="!canManage"
              :error="nameError(row.name, ITEM_NAME_MAX) !== null"
              :error-message="nameError(row.name, ITEM_NAME_MAX) ?? ''"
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
              :aria-label="`${item.name}, ${size.name}`"
              :readonly="!canManage"
              :error="canManage && cellError(row.cells[size.id] ?? '') !== null"
              error-message="Valor inválido"
              hide-bottom-space
            />
          </td>
          <td class="text-right">
            <q-toggle
              :model-value="item.active"
              label="Ativo"
              :aria-label="`${item.name}: ativo`"
              :disable="!canManage || saving"
              @update:model-value="(active: boolean) => setItemActive(item, active)"
            />
            <q-btn
              v-if="canManage"
              flat
              color="primary"
              label="Salvar"
              :aria-label="`Salvar ${item.name}`"
              :disable="!changes || saving"
              @click="changes && updateItem(item, changes)"
            />
          </td>
        </tr>
        <tr v-if="canManage">
          <td>
            <q-input
              v-model="draft.name"
              dense
              placeholder="Nova opção"
              :aria-label="`Nome da nova opção em ${group.name}`"
              :error="draftTouched && nameError(draft.name, ITEM_NAME_MAX) !== null"
              :error-message="nameError(draft.name, ITEM_NAME_MAX) ?? ''"
              hide-bottom-space
            />
          </td>
          <td v-for="size in columns" :key="size.id">
            <q-input
              v-model="draft.cells[size.id]"
              dense
              prefix="R$"
              inputmode="decimal"
              :aria-label="`Nova opção em ${group.name}, ${size.name}`"
              :error="draftTouched && cellError(draft.cells[size.id] ?? '') !== null"
              error-message="Valor inválido"
              hide-bottom-space
            />
          </td>
          <td class="text-right">
            <q-btn
              color="primary"
              label="Criar"
              :aria-label="`Criar opção em ${group.name}`"
              :disable="!draftInput || saving"
              @click="createItem(group, draft)"
            />
          </td>
        </tr>
      </tbody>
    </q-markup-table>
  </q-card>

  <q-dialog v-model="open">
    <q-card style="width: 480px; max-width: 100%">
      <q-card-section class="text-h6">
        {{ editing ? 'Editar grupo' : 'Novo grupo' }}
      </q-card-section>
      <q-card-section>
        <!-- Os avisos da página ficam atrás do diálogo: aparecem aqui também. -->
        <q-banner v-if="notice" class="bg-orange-1 q-mb-md" role="alert">{{ notice }}</q-banner>
        <q-banner v-if="error" class="bg-red-1 text-negative q-mb-md" role="alert">
          {{ error }}
        </q-banner>

        <q-form class="column q-gutter-y-sm" @submit="submit">
          <q-input
            v-model="form.name"
            label="Nome"
            :error="errors.name !== undefined"
            :error-message="errors.name"
          />
          <q-input
            v-model.number="form.minSelect"
            label="Mínimo de escolhas"
            inputmode="numeric"
            :error="errors.minSelect !== undefined"
            :error-message="errors.minSelect"
          />
          <q-input
            v-model.number="form.maxSelect"
            label="Máximo de escolhas"
            inputmode="numeric"
            :error="errors.maxSelect !== undefined"
            :error-message="errors.maxSelect"
          />
          <q-toggle
            v-model="form.allowPerFraction"
            label="O cliente pode pôr esta opção só em parte da pizza"
          />
          <q-input
            v-model.number="form.sort"
            label="Ordem"
            inputmode="numeric"
            :error="errors.sort !== undefined"
            :error-message="errors.sort"
          />
          <p class="text-caption">
            Borda: mínimo 1, máximo 1, sem escolha por fração, com uma opção 'Sem borda recheada' de
            preço 0. Adicionais: mínimo 0.
          </p>
          <div class="row q-gutter-sm justify-end">
            <q-btn v-close-popup flat label="Cancelar" />
            <q-btn type="submit" color="primary" label="Salvar" :loading="saving" />
          </div>
        </q-form>
      </q-card-section>
    </q-card>
  </q-dialog>
</template>
