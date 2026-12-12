<script setup lang="ts">
// Moldes: modules/pizza-catalog/tabs/OptionsTab.vue (grupo com preço por tamanho) e
// modules/product-catalog/tabs/AddonsTab.vue (grupo com preço único), agora em cartões de grupo
// com tabela e dois diálogos, no padrão das outras abas da Configuração.
import type { MenuGrid, MenuOptionGroup, MenuOptionItem } from '@foodflow/contracts';
import { computed, reactive, ref, shallowRef } from 'vue';
import { api } from '../../../boot/api';
import EmptyState from '../../../components/EmptyState.vue';
import FfCard from '../../../components/ui/FfCard.vue';
import FfNotice from '../../../components/ui/FfNotice.vue';
import FfTable, { type FfTableColumn } from '../../../components/ui/FfTable.vue';
import FfTag from '../../../components/ui/FfTag.vue';
import { optionCanSoldOut, optionFollowsProduct, soldOutLabel, soldOutText } from '../availability';
import { formatReais } from '../money';
import {
  comboChoices,
  comboLabel,
  groupChanges,
  groupFormErrors,
  groupGridName,
  groupPlacesText,
  groupRuleText,
  itemChanges,
  itemFormErrors,
  optionPriceText,
  toCreateGroup,
  toCreateItem,
  toGroupForm,
  toItemForm,
} from '../option-form';
import { moveDown, moveUp } from '../reorder';
import type { MenuConfigState } from '../useMenuConfig';

const props = defineProps<{ state: MenuConfigState }>();
const { menu, saving, error, notice, canManage, canToggle, save, toggleSoldOut } = props.state;

const groups = computed(() => menu.value?.optionGroups ?? []);
const grids = computed(() => menu.value?.grids ?? []);
const products = computed(() => menu.value?.products ?? []);
const gridOf = (group: MenuOptionGroup): MenuGrid | null =>
  grids.value.find((grid) => grid.id === group.gridId) ?? null;

function columnsOf(group: MenuOptionGroup): FfTableColumn[] {
  const grid = gridOf(group);
  return [
    { key: 'name', label: 'Opção' },
    ...(grid
      ? grid.sizes.map((size) => ({ key: size.id, label: size.name, num: true }))
      : [{ key: 'price', label: 'Preço', num: true }]),
    { key: 'soldout', label: 'Esgotado' },
    { key: 'active', label: 'Ativa' },
    ...(canManage.value ? [{ key: 'actions', label: 'Ações', srOnly: true }] : []),
  ];
}

const priceText = (item: MenuOptionItem, sizeId: string) => {
  const price = item.prices.find((stored) => stored.sizeId === sizeId);
  return price ? formatReais(price.priceCents) : '—';
};

const groupIds = () => groups.value.map((group) => group.id);
const moveGroup = (list: string[]) => save(() => api.reorderMenuOptionGroups(list));
const itemIds = (group: MenuOptionGroup) => group.items.map((item) => item.id);
const moveItem = (group: MenuOptionGroup, list: string[]) =>
  save(() => api.reorderMenuOptionItems(group.id, list));

const setGroupActive = (group: MenuOptionGroup, active: boolean) =>
  save(() => api.updateMenuOptionGroup(group.id, { version: group.version, active }));
const setItemActive = (item: MenuOptionItem, active: boolean) =>
  save(() => api.updateMenuOptionItem(item.id, { version: item.version, active }));

// Diálogo do grupo

const groupOpen = ref(false);
/** null: o diálogo está criando. */
const editingGroup = shallowRef<MenuOptionGroup | null>(null);
const groupForm = reactive(toGroupForm());
const groupSubmitted = ref(false);
const groupErrors = computed(() => (groupSubmitted.value ? groupFormErrors(groupForm) : {}));
const NO_GRID = '';
const gridOptions = computed(() => [
  { value: NO_GRID, label: 'Sem tamanhos' },
  ...grids.value.map((grid) => ({ value: grid.id, label: grid.name })),
]);

function fillGroup(group?: MenuOptionGroup) {
  editingGroup.value = group ?? null;
  groupSubmitted.value = false;
  Object.assign(groupForm, toGroupForm(group));
}

function openGroup(group?: MenuOptionGroup) {
  // Um aviso de uma ação anterior não é deste diálogo.
  error.value = null;
  notice.value = null;
  fillGroup(group);
  groupOpen.value = true;
}

async function submitGroup() {
  groupSubmitted.value = true;
  if (Object.keys(groupFormErrors(groupForm)).length > 0) return;
  const original = editingGroup.value;
  if (!original) {
    if (await save(() => api.createMenuOptionGroup(toCreateGroup(groupForm)))) {
      groupOpen.value = false;
    }
    return;
  }
  const changes = groupChanges(original, groupForm);
  if (!changes || (await save(() => api.updateMenuOptionGroup(original.id, changes)))) {
    groupOpen.value = false;
    return;
  }
  // Depois de um conflito, o formulário passa a mostrar o que está gravado.
  const current = groups.value.find((group) => group.id === original.id);
  if (current && current.version !== original.version) fillGroup(current);
}

// Diálogo da opção

const itemOpen = ref(false);
const itemGroup = shallowRef<MenuOptionGroup | null>(null);
/** null: o diálogo está criando. */
const editingItem = shallowRef<MenuOptionItem | null>(null);
const itemForm = reactive(toItemForm([]));
const itemSubmitted = ref(false);
const itemSizes = computed(() => (itemGroup.value ? (gridOf(itemGroup.value)?.sizes ?? []) : []));
const itemErrors = computed(() =>
  itemSubmitted.value && itemGroup.value
    ? itemFormErrors(itemForm, itemGroup.value, itemSizes.value)
    : {},
);
const isCombo = computed(() => itemGroup.value?.gridId === null && itemForm.kind === 'combo');
/** Na edição do combo a variação não muda. */
const comboLocked = computed(() => editingItem.value?.variantId != null);

const KIND_OPTIONS = [
  { value: 'addon', label: 'Adicional' },
  { value: 'combo', label: 'Produto (combo)' },
];

interface ComboOption {
  value: string;
  label: string;
  /** Cabeçalho do produto: não se escolhe. */
  header?: boolean;
  disable?: boolean;
}
const comboOptions = computed<ComboOption[]>(() =>
  menu.value
    ? comboChoices(menu.value).flatMap((choice) => [
        {
          value: `header-${choice.productId}`,
          label: choice.productName,
          header: true,
          disable: true,
        },
        ...choice.variants.map((variant) => ({ value: variant.id, label: variant.name })),
      ])
    : [],
);
/** Na edição, a variação pode já não estar entre as ativas: o rótulo vem do cardápio. */
const comboDisplay = computed(() =>
  editingItem.value ? comboLabel(editingItem.value, products.value) : '',
);

function fillItem(group: MenuOptionGroup, item?: MenuOptionItem) {
  itemGroup.value = group;
  editingItem.value = item ?? null;
  itemSubmitted.value = false;
  Object.assign(itemForm, toItemForm(gridOf(group)?.sizes ?? [], item));
}

function openItem(group: MenuOptionGroup, item?: MenuOptionItem) {
  error.value = null;
  notice.value = null;
  fillItem(group, item);
  itemOpen.value = true;
}

async function submitItem() {
  itemSubmitted.value = true;
  const group = itemGroup.value;
  if (!group || Object.keys(itemFormErrors(itemForm, group, itemSizes.value)).length > 0) return;
  const original = editingItem.value;
  if (!original) {
    const input = toCreateItem(itemForm, group, itemSizes.value);
    if (await save(() => api.createMenuOptionItem(group.id, input))) itemOpen.value = false;
    return;
  }
  const changes = itemChanges(original, group, itemForm, itemSizes.value);
  if (!changes || (await save(() => api.updateMenuOptionItem(original.id, changes)))) {
    itemOpen.value = false;
    return;
  }
  const freshGroup = groups.value.find((entry) => entry.id === group.id);
  const current = freshGroup?.items.find((item) => item.id === original.id);
  if (freshGroup && current && current.version !== original.version) fillItem(freshGroup, current);
}
</script>

<template>
  <FfCard
    title="Adicionais"
    description="Grupos de opções, como Borda, Extras ou Combo. Cada grupo é ligado a categorias aqui, na aba Categorias, ou a produtos, no formulário do produto."
  >
    <template v-if="canManage" #actions>
      <q-btn
        class="ff-tap"
        icon="add"
        @click="openGroup()"
        color="primary"
        unelevated
        no-caps
        :label="$q.screen.lt.sm ? undefined : 'Novo grupo'"
        :round="$q.screen.lt.sm"
        aria-label="Novo grupo"
      />
    </template>
    <EmptyState
      v-if="groups.length === 0"
      icon="tune"
      title="Nenhum grupo cadastrado"
      text="Crie um grupo, como Borda ou Adicionais, para pôr as opções."
    />
  </FfCard>

  <FfCard
    v-for="(group, index) in groups"
    :key="group.id"
    flush
    :title="group.name"
    :description="
      [
        groupRuleText(group.minSelect, group.maxSelect),
        groupGridName(group, grids),
        ...(group.allowPerPart ? ['Escolha por parte'] : []),
      ].join(' · ')
    "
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
        <template v-if="canManage">
          <q-btn
            class="ff-tap"
            icon="edit"
            @click="openGroup(group)"
            outline
            no-caps
            :label="$q.screen.lt.sm ? undefined : 'Editar'"
            :round="$q.screen.lt.sm"
            aria-label="Editar"
          />
          <q-btn
            class="ff-tap"
            icon="add"
            @click="openItem(group)"
            color="primary"
            unelevated
            no-caps
            :label="$q.screen.lt.sm ? undefined : 'Nova opção'"
            :round="$q.screen.lt.sm"
            aria-label="Nova opção"
          />
          <q-btn
            icon="arrow_upward"
            :aria-label="`Subir o grupo ${group.name}`"
            :disable="saving || index === 0"
            @click="moveGroup(moveUp(groupIds(), index))"
            flat
            no-caps
            round
          />
          <q-btn
            icon="arrow_downward"
            :aria-label="`Descer o grupo ${group.name}`"
            :disable="saving || index === groups.length - 1"
            @click="moveGroup(moveDown(groupIds(), index))"
            flat
            no-caps
            round
          />
        </template>
      </div>
    </template>

    <p class="options__places">{{ menu ? groupPlacesText(group.id, menu) : '' }}</p>
    <p v-if="group.items.length === 0" class="options__empty">Nenhuma opção neste grupo ainda.</p>
    <FfTable
      v-else
      class="cfg-table"
      :columns="columnsOf(group)"
      :label="`Opções de ${group.name}`"
    >
      <tr
        v-for="(item, itemIndex) in group.items"
        :key="item.id"
        :class="{ 'ff-table__click': canManage, options__off: !item.active }"
        @click="canManage ? openItem(group, item) : undefined"
      >
        <td data-label="Opção">
          <div class="options__name">
            {{ item.variantId ? comboLabel(item, products) : item.name }}
            <FfTag
              v-if="optionCanSoldOut(item, group) && soldOutText(item.availability)"
              tone="attention"
              :label="soldOutText(item.availability)!"
              class="options__tag"
            />
          </div>
        </td>
        <template v-if="gridOf(group)">
          <td
            v-for="size in gridOf(group)!.sizes"
            :key="size.id"
            :data-label="size.active ? size.name : `${size.name} (inativo)`"
            class="ff-table__num"
            :class="{ options__off: !size.active }"
          >
            {{ priceText(item, size.id) }}
          </td>
        </template>
        <td v-else data-label="Preço" class="ff-table__num">{{ optionPriceText(item) }}</td>
        <td
          data-label="Esgotado"
          class="ff-table__ctl options__soldout"
          :class="{
            'options__soldout--none': !optionFollowsProduct(item) && !optionCanSoldOut(item, group),
          }"
          @click.stop
          @keydown.stop
        >
          <span v-if="optionFollowsProduct(item)" class="options__follow">Segue o produto</span>
          <q-toggle
            v-else-if="optionCanSoldOut(item, group)"
            :model-value="item.availability.soldOut"
            color="primary"
            :aria-label="soldOutLabel(item.name ?? '')"
            :disable="saving || !canToggle"
            @update:model-value="
              (soldOut: boolean) => toggleSoldOut('menu_option', item.id, soldOut)
            "
          />
        </td>
        <td class="ff-table__ctl" @click.stop @keydown.stop>
          <q-toggle
            :model-value="item.active"
            color="primary"
            :aria-label="`${item.variantId ? comboLabel(item, products) : item.name}: ativa`"
            :disable="saving || !canManage"
            @update:model-value="(active: boolean) => setItemActive(item, active)"
          />
        </td>
        <td v-if="canManage" class="ff-table__actions" @click.stop @keydown.stop>
          <q-btn
            icon="edit"
            :aria-label="`Editar ${item.variantId ? comboLabel(item, products) : item.name}`"
            @click="openItem(group, item)"
            flat
            no-caps
            round
          />
          <q-btn
            icon="arrow_upward"
            :aria-label="`Subir ${item.variantId ? comboLabel(item, products) : item.name}`"
            :disable="saving || itemIndex === 0"
            @click="moveItem(group, moveUp(itemIds(group), itemIndex))"
            flat
            no-caps
            round
          />
          <q-btn
            icon="arrow_downward"
            :aria-label="`Descer ${item.variantId ? comboLabel(item, products) : item.name}`"
            :disable="saving || itemIndex === group.items.length - 1"
            @click="moveItem(group, moveDown(itemIds(group), itemIndex))"
            flat
            no-caps
            round
          />
        </td>
      </tr>
    </FfTable>
  </FfCard>

  <q-dialog v-model="groupOpen">
    <q-card class="dialog-card">
      <q-card-section>
        <h2 class="dialog-card__title">{{ editingGroup ? 'Editar grupo' : 'Novo grupo' }}</h2>
      </q-card-section>
      <q-card-section class="dialog-card__body">
        <!-- Os avisos da página ficam atrás do diálogo: aparecem aqui também. -->
        <FfNotice v-if="notice" tone="attention">{{ notice }}</FfNotice>
        <FfNotice v-if="error" tone="error">{{ error }}</FfNotice>
        <form id="option-group-form" class="dialog-card__body" @submit.prevent="submitGroup">
          <q-input
            v-model="groupForm.name"
            outlined
            stack-label
            label="Nome"
            :error="!!groupErrors.name"
            :error-message="groupErrors.name ?? undefined"
            hide-bottom-space
          />
          <q-input
            v-model.number="groupForm.minSelect"
            inputmode="numeric"
            outlined
            stack-label
            label="Mínimo de escolhas"
            :error="!!groupErrors.minSelect"
            :error-message="groupErrors.minSelect ?? undefined"
            hide-bottom-space
          />
          <q-input
            v-model.number="groupForm.maxSelect"
            inputmode="numeric"
            outlined
            stack-label
            label="Máximo de escolhas"
            :error="!!groupErrors.maxSelect"
            :error-message="groupErrors.maxSelect ?? undefined"
            hide-bottom-space
          />
          <q-select
            v-model="groupForm.gridId"
            :options="gridOptions"
            emit-value
            map-options
            :disable="editingGroup !== null"
            outlined
            stack-label
            label="Grade de tamanhos"
            :hint="
              editingGroup
                ? 'A grade de um grupo não muda'
                : 'Com grade, cada opção tem um preço por tamanho. Sem tamanhos, o preço é único.'
            "
          />
          <q-item v-if="groupForm.gridId !== NO_GRID" tag="label" class="q-px-none">
            <q-item-section>
              <q-item-label class="text-weight-bold">Escolha por parte</q-item-label>
              <q-item-label caption>O cliente pode pôr a opção só em parte do item</q-item-label>
            </q-item-section>
            <q-item-section side>
              <q-toggle
                v-model="groupForm.allowPerPart"
                color="primary"
                aria-label="Escolha por parte"
              />
            </q-item-section>
          </q-item>
        </form>
      </q-card-section>
      <q-card-actions align="right" class="dialog-card__actions">
        <q-btn v-close-popup label="Cancelar" outline no-caps />
        <q-btn
          type="submit"
          form="option-group-form"
          label="Salvar"
          :loading="saving"
          color="primary"
          unelevated
          no-caps
        />
      </q-card-actions>
    </q-card>
  </q-dialog>

  <q-dialog v-model="itemOpen">
    <q-card class="dialog-card">
      <q-card-section>
        <h2 class="dialog-card__title">
          {{ editingItem ? 'Editar opção' : 'Nova opção' }}
          <span v-if="itemGroup" class="dialog-card__sub">· {{ itemGroup.name }}</span>
        </h2>
      </q-card-section>
      <q-card-section class="dialog-card__body">
        <FfNotice v-if="notice" tone="attention">{{ notice }}</FfNotice>
        <FfNotice v-if="error" tone="error">{{ error }}</FfNotice>
        <form id="option-item-form" class="dialog-card__body" @submit.prevent="submitItem">
          <template v-if="itemGroup && itemGroup.gridId !== null">
            <q-input
              v-model="itemForm.name"
              outlined
              stack-label
              label="Nome"
              :error="!!itemErrors.name"
              :error-message="itemErrors.name ?? undefined"
              hide-bottom-space
            />
            <q-input
              v-for="size in itemSizes"
              :key="size.id"
              :model-value="itemForm.cells[size.id] ?? ''"
              prefix="R$"
              inputmode="decimal"
              @update:model-value="(text) => (itemForm.cells[size.id] = String(text ?? ''))"
              outlined
              stack-label
              :label="size.active ? size.name : `${size.name} (inativo)`"
              :hint="size.active ? '' : 'Pode ficar vazio enquanto o tamanho está inativo'"
              :error="!!itemErrors[size.id]"
              :error-message="itemErrors[size.id] ?? undefined"
            />
          </template>
          <template v-else>
            <div v-if="!editingItem" class="options__kind">
              <div class="text-caption">Tipo da opção</div>
              <q-btn-toggle
                v-model="itemForm.kind"
                :options="KIND_OPTIONS"
                no-caps
                unelevated
                toggle-color="primary"
                role="group"
                aria-label="Tipo da opção"
              />
            </div>
            <q-input
              v-if="!isCombo"
              v-model="itemForm.name"
              outlined
              stack-label
              label="Nome"
              :error="!!itemErrors.name"
              :error-message="itemErrors.name ?? undefined"
              hide-bottom-space
            />
            <q-select
              v-else-if="comboLocked"
              :model-value="comboDisplay"
              :options="[]"
              outlined
              stack-label
              label="Produto e variação"
              :hint="
                comboLocked
                  ? 'A variação de uma opção de combo não muda'
                  : 'Só produtos de categorias sem tamanhos'
              "
              disable
            />
            <q-select
              v-else
              v-model="itemForm.variantId"
              :options="comboOptions"
              emit-value
              map-options
              outlined
              stack-label
              label="Produto e variação"
              :hint="
                comboLocked
                  ? 'A variação de uma opção de combo não muda'
                  : 'Só produtos de categorias sem tamanhos'
              "
              :error="!!itemErrors.variantId"
              :error-message="itemErrors.variantId ?? undefined"
              option-value="value"
              option-label="label"
              option-disable="disable"
            >
              <template #option="scope">
                <q-item-label v-if="scope.opt.header" header class="options__combo-head">
                  {{ scope.opt.label }}
                </q-item-label>
                <q-item v-else v-bind="scope.itemProps" class="options__combo-item">
                  <q-item-section>{{ scope.opt.label }}</q-item-section>
                </q-item>
              </template>
            </q-select>
            <q-input
              v-model="itemForm.price"
              prefix="R$"
              inputmode="decimal"
              outlined
              stack-label
              :label="isCombo ? 'Acréscimo' : 'Preço'"
              :hint="isCombo ? 'Zero se o produto vem incluso' : ''"
              :error="!!itemErrors.price"
              :error-message="itemErrors.price ?? undefined"
            />
          </template>
        </form>
      </q-card-section>
      <q-card-actions align="right" class="dialog-card__actions">
        <q-btn v-close-popup label="Cancelar" outline no-caps />
        <q-btn
          type="submit"
          form="option-item-form"
          label="Salvar"
          :loading="saving"
          color="primary"
          unelevated
          no-caps
        />
      </q-card-actions>
    </q-card>
  </q-dialog>
</template>

<style scoped>
.options__kind {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.options__tools {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}

.options__places {
  margin: 0;
  padding: 0 28px;
  font-size: 14px;
  color: var(--ff-text-3);
}

.options__empty {
  margin: 0;
  padding: 0 28px;
  color: var(--ff-text-3);
}

.options__off {
  color: var(--ff-text-3);
}

.options__combo-head {
  padding: 8px 16px 2px;
  font-weight: 700;
  color: var(--ff-text-1, inherit);
}

.options__combo-item {
  padding-left: 28px;
}

.options__name {
  min-width: 0;
}

.options__tag {
  display: block;
  width: fit-content;
  margin-top: 4px;
}

.options__follow {
  color: var(--ff-text-3);
  font-size: 13px;
}

/* No celular, as três ações (editar e as setas) ocupam mais que o lápis do kit:
   o toggle e o nome abrem espaço para elas. */
@media (max-width: 599px) {
  .cfg-table :deep(td.ff-table__ctl) {
    right: 150px;
  }

  /* O esgotado é uma linha da ficha, com o rótulo; só a chave de ativa fica no canto. */
  .cfg-table :deep(td.ff-table__ctl.options__soldout) {
    position: static;
    width: auto;
  }

  .cfg-table :deep(td.ff-table__ctl.options__soldout)::before {
    content: attr(data-label);
  }

  /* A etiqueta quebra a linha: nome e etiqueta cabem no espaço que as ações deixam. */
  .cfg-table :deep(.options__tag) {
    max-width: 100%;
    white-space: normal;
    border-radius: 12px;
  }

  .cfg-table :deep(td.options__soldout--none) {
    display: none;
  }

  .cfg-table :deep(td:first-child) {
    padding-right: 200px;
  }
}

.dialog-card {
  width: min(480px, 92vw);
  max-height: 92vh;
  overflow: auto;
  border-radius: var(--ff-radius-card);
}

.dialog-card__title {
  margin: 0;
  font-size: 20px;
  font-weight: 700;
}

.dialog-card__sub {
  font-weight: 400;
  color: var(--ff-text-3);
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
</style>
