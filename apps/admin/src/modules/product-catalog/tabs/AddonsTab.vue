<script setup lang="ts">
import type { ProductOptionGroup, ProductOptionItem } from '@foodflow/contracts';
import { reactive, ref, watch } from 'vue';
import { api } from '../../../boot/api';
import {
  groupChanges,
  groupError,
  itemChanges,
  itemError,
  toGroupForm,
  toGroupInput,
  toItemForm,
  toItemInput,
  type GroupFormValues,
  type ItemFormValues,
} from '../group-form';
import { moveDown, moveUp } from '../reorder';
import type { ProductCatalogState } from '../useProductCatalog';

const props = defineProps<{ state: ProductCatalogState }>();
const { catalog, saving, canManage, save } = props.state;

type GroupDraft = GroupFormValues & { version: number; active: boolean };
type ItemDraft = ItemFormValues & { version: number; active: boolean };

/** Rascunhos por linha; recomeçam do gravado quando a versão muda. */
const groupDrafts = reactive<Record<string, GroupDraft>>({});
const itemDrafts = reactive<Record<string, ItemDraft>>({});
const newItems = reactive<Record<string, ItemFormValues>>({});
const newGroup = reactive(toGroupForm());

watch(
  catalog,
  (value) => {
    for (const group of value?.optionGroups ?? []) {
      if (groupDrafts[group.id]?.version !== group.version) {
        groupDrafts[group.id] = {
          version: group.version,
          active: group.active,
          ...toGroupForm(group),
        };
      }
      newItems[group.id] ??= toItemForm();
      for (const item of group.items) {
        if (itemDrafts[item.id]?.version === item.version) continue;
        itemDrafts[item.id] = { version: item.version, active: item.active, ...toItemForm(item) };
      }
    }
  },
  { immediate: true },
);

const message = ref<string | null>(null);
const fail = (text: string | null) => {
  message.value = text;
  return text !== null;
};

function saveGroup(group: ProductOptionGroup) {
  const draft = groupDrafts[group.id]!;
  if (fail(groupError(draft))) return;
  const changes = {
    ...groupChanges(group, draft),
    ...(draft.active !== group.active && { active: draft.active }),
  };
  if (Object.keys(changes).length === 0) return;
  void save(() => api.updateProductOptionGroup(group.id, { version: group.version, ...changes }));
}

async function createGroup() {
  if (fail(groupError(newGroup))) return;
  if (await save(() => api.createProductOptionGroup(toGroupInput(newGroup)))) {
    Object.assign(newGroup, toGroupForm());
  }
}

function saveItem(item: ProductOptionItem) {
  const draft = itemDrafts[item.id]!;
  if (fail(itemError(draft))) return;
  const changes = {
    ...itemChanges(item, draft),
    ...(draft.active !== item.active && { active: draft.active }),
  };
  if (Object.keys(changes).length === 0) return;
  void save(() => api.updateProductOptionItem(item.id, { version: item.version, ...changes }));
}

async function createItem(group: ProductOptionGroup) {
  const draft = newItems[group.id]!;
  if (fail(itemError(draft))) return;
  if (await save(() => api.createProductOptionItem(group.id, toItemInput(draft)))) {
    newItems[group.id] = toItemForm();
  }
}

const groupIds = () => catalog.value?.optionGroups.map((group) => group.id) ?? [];
</script>

<template>
  <q-banner v-if="message" class="bg-red-1 text-negative q-mb-md" role="alert">
    {{ message }}
  </q-banner>
  <p v-if="catalog?.optionGroups.length === 0">Nenhum grupo de adicionais cadastrado.</p>

  <q-card
    v-for="(group, groupIndex) in catalog?.optionGroups"
    :key="group.id"
    bordered
    flat
    class="q-mb-md"
  >
    <q-card-section class="row items-center q-gutter-sm no-wrap">
      <q-input
        v-model="groupDrafts[group.id]!.name"
        dense
        class="col"
        label="Grupo"
        :disable="!canManage || saving"
      />
      <q-input
        v-model.number="groupDrafts[group.id]!.minSelect"
        dense
        type="number"
        style="width: 90px"
        label="Mínimo"
        :disable="!canManage || saving"
      />
      <q-input
        v-model.number="groupDrafts[group.id]!.maxSelect"
        dense
        type="number"
        style="width: 90px"
        label="Máximo"
        :disable="!canManage || saving"
      />
      <q-toggle
        v-model="groupDrafts[group.id]!.active"
        label="Ativo"
        :aria-label="`${group.name}: ativo`"
        :disable="!canManage || saving"
      />
      <template v-if="canManage">
        <q-btn
          dense
          color="primary"
          label="Salvar"
          :aria-label="`Salvar grupo ${group.name}`"
          :disable="saving"
          @click="saveGroup(group)"
        />
        <q-btn
          flat
          round
          dense
          icon="arrow_upward"
          :aria-label="`Subir grupo ${group.name}`"
          :disable="saving || groupIndex === 0"
          @click="save(() => api.reorderProductOptionGroups(moveUp(groupIds(), groupIndex)))"
        />
        <q-btn
          flat
          round
          dense
          icon="arrow_downward"
          :aria-label="`Descer grupo ${group.name}`"
          :disable="saving || groupIndex === (catalog?.optionGroups.length ?? 0) - 1"
          @click="save(() => api.reorderProductOptionGroups(moveDown(groupIds(), groupIndex)))"
        />
      </template>
    </q-card-section>
    <q-separator />
    <q-card-section>
      <div
        v-for="(item, itemIndex) in group.items"
        :key="item.id"
        class="row items-center q-gutter-sm no-wrap q-mb-xs"
      >
        <q-input
          v-model="itemDrafts[item.id]!.name"
          dense
          class="col"
          label="Opção"
          :disable="!canManage || saving"
        />
        <q-input
          v-model="itemDrafts[item.id]!.price"
          dense
          style="width: 100px"
          label="Preço"
          inputmode="decimal"
          :disable="!canManage || saving"
        />
        <q-toggle
          v-model="itemDrafts[item.id]!.active"
          label="Ativa"
          :aria-label="`${item.name}: ativa`"
          :disable="!canManage || saving"
        />
        <template v-if="canManage">
          <q-btn
            dense
            color="primary"
            label="Salvar"
            :aria-label="`Salvar opção ${item.name}`"
            :disable="saving"
            @click="saveItem(item)"
          />
          <q-btn
            flat
            round
            dense
            icon="arrow_upward"
            :aria-label="`Subir ${item.name}`"
            :disable="saving || itemIndex === 0"
            @click="
              save(() =>
                api.reorderProductOptionItems(
                  group.id,
                  moveUp(
                    group.items.map((entry) => entry.id),
                    itemIndex,
                  ),
                ),
              )
            "
          />
          <q-btn
            flat
            round
            dense
            icon="arrow_downward"
            :aria-label="`Descer ${item.name}`"
            :disable="saving || itemIndex === group.items.length - 1"
            @click="
              save(() =>
                api.reorderProductOptionItems(
                  group.id,
                  moveDown(
                    group.items.map((entry) => entry.id),
                    itemIndex,
                  ),
                ),
              )
            "
          />
        </template>
      </div>
      <div
        v-if="canManage && newItems[group.id]"
        class="row items-center q-gutter-sm no-wrap q-mt-sm"
      >
        <q-input
          v-model="newItems[group.id]!.name"
          dense
          class="col"
          label="Nova opção"
          :disable="saving"
        />
        <q-input
          v-model="newItems[group.id]!.price"
          dense
          style="width: 100px"
          label="Preço"
          inputmode="decimal"
          :disable="saving"
        />
        <q-btn
          dense
          color="primary"
          label="Adicionar"
          :aria-label="`Adicionar opção em ${group.name}`"
          :disable="saving"
          @click="createItem(group)"
        />
      </div>
    </q-card-section>
  </q-card>

  <div v-if="canManage" class="row items-center q-gutter-sm no-wrap">
    <q-input
      v-model="newGroup.name"
      dense
      outlined
      class="col"
      label="Novo grupo"
      :disable="saving"
    />
    <q-input
      v-model.number="newGroup.minSelect"
      dense
      outlined
      type="number"
      style="width: 90px"
      label="Mínimo"
      :disable="saving"
    />
    <q-input
      v-model.number="newGroup.maxSelect"
      dense
      outlined
      type="number"
      style="width: 90px"
      label="Máximo"
      :disable="saving"
    />
    <q-btn color="primary" icon="add" label="Criar grupo" :disable="saving" @click="createGroup" />
  </div>
</template>
