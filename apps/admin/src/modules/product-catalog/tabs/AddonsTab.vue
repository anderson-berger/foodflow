<script setup lang="ts">
import type { ProductOptionGroup, ProductOptionItem } from '@foodflow/contracts';
import { reactive, ref, shallowRef } from 'vue';
import { api } from '../../../boot/api';
import EmptyState from '../../../components/EmptyState.vue';
import FfButton from '../../../components/ui/FfButton.vue';
import FfCard from '../../../components/ui/FfCard.vue';
import FfField from '../../../components/ui/FfField.vue';
import FfListRow from '../../../components/ui/FfListRow.vue';
import FfNotice from '../../../components/ui/FfNotice.vue';
import { formatCents } from '../../pizza-catalog/money';
import { groupRuleText } from '../../pizza-catalog/option-groups';
import {
  groupChanges,
  groupError,
  itemChanges,
  itemError,
  toGroupForm,
  toGroupInput,
  toItemForm,
  toItemInput,
} from '../group-form';
import { moveDown, moveUp } from '../reorder';
import type { ProductCatalogState } from '../useProductCatalog';

const props = defineProps<{ state: ProductCatalogState }>();
const { catalog, saving, error, notice, canManage, save } = props.state;

const groupIds = () => catalog.value?.optionGroups.map((group) => group.id) ?? [];

// ── Grupo ──────────────────────────────────────────────────────────

const groupOpen = ref(false);
/** null: o diálogo está criando. */
const editingGroup = shallowRef<ProductOptionGroup | null>(null);
const groupForm = reactive(toGroupForm());
const groupMessage = ref<string | null>(null);

function openGroup(group?: ProductOptionGroup) {
  // Um aviso de uma ação anterior não é deste diálogo.
  error.value = null;
  notice.value = null;
  editingGroup.value = group ?? null;
  groupMessage.value = null;
  Object.assign(groupForm, toGroupForm(group));
  groupOpen.value = true;
}

const setGroupActive = (group: ProductOptionGroup, active: boolean) =>
  save(() => api.updateProductOptionGroup(group.id, { version: group.version, active }));

async function submitGroup() {
  groupMessage.value = groupError(groupForm);
  if (groupMessage.value) return;
  const original = editingGroup.value;
  if (!original) {
    if (await save(() => api.createProductOptionGroup(toGroupInput(groupForm)))) {
      groupOpen.value = false;
    }
    return;
  }
  const changes = groupChanges(original, groupForm);
  if (
    !changes ||
    (await save(() =>
      api.updateProductOptionGroup(original.id, { version: original.version, ...changes }),
    ))
  ) {
    groupOpen.value = false;
    return;
  }
  // Depois de um conflito, o formulário passa a mostrar o que está gravado.
  const current = catalog.value?.optionGroups.find((group) => group.id === original.id);
  if (current && current.version !== original.version) openGroup(current);
}

// ── Opção ──────────────────────────────────────────────────────────

const itemOpen = ref(false);
/** O grupo onde a opção vive ou será criada. */
const itemGroup = shallowRef<ProductOptionGroup | null>(null);
/** null: o diálogo está criando. */
const editingItem = shallowRef<ProductOptionItem | null>(null);
const itemForm = reactive(toItemForm());
const itemMessage = ref<string | null>(null);

function openItem(group: ProductOptionGroup, item?: ProductOptionItem) {
  error.value = null;
  notice.value = null;
  itemGroup.value = group;
  editingItem.value = item ?? null;
  itemMessage.value = null;
  Object.assign(itemForm, toItemForm(item));
  itemOpen.value = true;
}

const setItemActive = (item: ProductOptionItem, active: boolean) =>
  save(() => api.updateProductOptionItem(item.id, { version: item.version, active }));

async function submitItem() {
  itemMessage.value = itemError(itemForm);
  if (itemMessage.value) return;
  const group = itemGroup.value!;
  const original = editingItem.value;
  if (!original) {
    if (await save(() => api.createProductOptionItem(group.id, toItemInput(itemForm)))) {
      itemOpen.value = false;
    }
    return;
  }
  const changes = itemChanges(original, itemForm);
  if (
    !changes ||
    (await save(() =>
      api.updateProductOptionItem(original.id, { version: original.version, ...changes }),
    ))
  ) {
    itemOpen.value = false;
    return;
  }
  const current = catalog.value?.optionGroups
    .flatMap((entry) => entry.items)
    .find((entry) => entry.id === original.id);
  if (current && current.version !== original.version) openItem(group, current);
}
</script>

<template>
  <header class="addons__head">
    <h2 class="addons__head-title">Grupos</h2>
    <div v-if="canManage" class="addons__head-action">
      <FfButton icon="add" label="Novo grupo" @click="openGroup()" />
    </div>
  </header>

  <EmptyState
    v-if="catalog?.optionGroups.length === 0"
    icon="tune"
    title="Nenhum grupo de adicionais"
    text="Crie um grupo, como Molhos ou Extras, para pôr as opções."
  />
  <FfCard
    v-for="(group, groupIndex) in catalog?.optionGroups"
    :key="group.id"
    flush
    :title="group.name"
    :description="groupRuleText(group.minSelect, group.maxSelect)"
    class="addons__group"
  >
    <template v-if="canManage" #actions>
      <div class="addons__tools">
        <q-toggle
          :model-value="group.active"
          color="primary"
          label="Ativo"
          :aria-label="`${group.name}: ativo`"
          :disable="saving"
          @update:model-value="(active: boolean) => setGroupActive(group, active)"
        />
        <FfButton
          variant="text"
          icon="edit"
          icon-only
          :aria-label="`Editar o grupo ${group.name}`"
          @click="openGroup(group)"
        />
        <FfButton
          variant="text"
          icon="arrow_upward"
          icon-only
          :aria-label="`Subir grupo ${group.name}`"
          :disable="saving || groupIndex === 0"
          @click="save(() => api.reorderProductOptionGroups(moveUp(groupIds(), groupIndex)))"
        />
        <FfButton
          variant="text"
          icon="arrow_downward"
          icon-only
          :aria-label="`Descer grupo ${group.name}`"
          :disable="saving || groupIndex === (catalog?.optionGroups.length ?? 0) - 1"
          @click="save(() => api.reorderProductOptionGroups(moveDown(groupIds(), groupIndex)))"
        />
      </div>
    </template>

    <p v-if="group.items.length === 0" class="addons__empty">Nenhuma opção neste grupo.</p>
    <FfListRow
      v-for="(item, itemIndex) in group.items"
      :key="item.id"
      :title="item.name"
      :subtitle="formatCents(item.priceCents)"
      icon="add_circle"
      @click="canManage ? openItem(group, item) : undefined"
    >
      <template v-if="canManage" #actions>
        <q-toggle
          :model-value="item.active"
          color="primary"
          label="Ativa"
          :aria-label="`${item.name}: ativa`"
          :disable="saving"
          @update:model-value="(active: boolean) => setItemActive(item, active)"
        />
        <FfButton
          variant="text"
          icon="edit"
          icon-only
          :aria-label="`Editar ${item.name}`"
          @click="openItem(group, item)"
        />
        <FfButton
          variant="text"
          icon="arrow_upward"
          icon-only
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
        <FfButton
          variant="text"
          icon="arrow_downward"
          icon-only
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
    </FfListRow>
    <div v-if="canManage" class="addons__add">
      <FfButton
        variant="tonal"
        icon="add"
        label="Nova opção"
        :aria-label="`Nova opção em ${group.name}`"
        @click="openItem(group)"
      />
    </div>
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
        <FfNotice v-if="groupMessage" tone="error">{{ groupMessage }}</FfNotice>
        <form id="addon-group-form" class="dialog-card__body" @submit.prevent="submitGroup">
          <FfField v-model="groupForm.name" label="Nome" />
          <FfField label="Mínimo de escolhas" help="0 deixa o grupo opcional.">
            <template #default="{ id }">
              <q-input
                :for="id"
                v-model.number="groupForm.minSelect"
                outlined
                type="number"
                hide-bottom-space
              />
            </template>
          </FfField>
          <FfField label="Máximo de escolhas">
            <template #default="{ id }">
              <q-input
                :for="id"
                v-model.number="groupForm.maxSelect"
                outlined
                type="number"
                hide-bottom-space
              />
            </template>
          </FfField>
        </form>
      </q-card-section>
      <q-card-actions align="right" class="dialog-card__actions">
        <FfButton v-close-popup variant="secondary" label="Cancelar" />
        <FfButton type="submit" form="addon-group-form" label="Salvar" :loading="saving" />
      </q-card-actions>
    </q-card>
  </q-dialog>

  <q-dialog v-model="itemOpen">
    <q-card class="dialog-card">
      <q-card-section>
        <h2 class="dialog-card__title">{{ editingItem ? 'Editar opção' : 'Nova opção' }}</h2>
      </q-card-section>
      <q-card-section class="dialog-card__body">
        <FfNotice v-if="notice" tone="attention">{{ notice }}</FfNotice>
        <FfNotice v-if="error" tone="error">{{ error }}</FfNotice>
        <FfNotice v-if="itemMessage" tone="error">{{ itemMessage }}</FfNotice>
        <form id="addon-item-form" class="dialog-card__body" @submit.prevent="submitItem">
          <FfField v-model="itemForm.name" label="Nome" />
          <FfField v-model="itemForm.price" label="Preço" prefix="R$" inputmode="decimal" />
        </form>
      </q-card-section>
      <q-card-actions align="right" class="dialog-card__actions">
        <FfButton v-close-popup variant="secondary" label="Cancelar" />
        <FfButton type="submit" form="addon-item-form" label="Salvar" :loading="saving" />
      </q-card-actions>
    </q-card>
  </q-dialog>
</template>

<style scoped>
.addons__head {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 16px;
}

.addons__head-title {
  margin: 0;
  font-size: 20px;
  font-weight: 700;
}

.addons__head-action {
  display: flex;
  gap: 12px;
  align-items: center;
}

.addons__group + .addons__group {
  margin-top: 20px;
}

.addons__tools {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}

.addons__empty {
  margin: 0;
  padding: 0 28px;
  color: var(--ff-text-3);
}

.addons__add {
  padding: 12px 28px 0;
  border-top: 1px solid var(--ff-divider);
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

@media (max-width: 599px) {
  .addons__add,
  .addons__empty {
    padding-inline: 18px;
  }
}
</style>
