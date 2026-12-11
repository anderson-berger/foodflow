<script setup lang="ts">
// Molde: modules/product-catalog/tabs/CategoriesTab.vue, em tabela e com a grade.
import type { MenuCategory } from '@foodflow/contracts';
import { computed, ref, shallowRef } from 'vue';
import { api } from '../../../boot/api';
import EmptyState from '../../../components/EmptyState.vue';
import FfButton from '../../../components/ui/FfButton.vue';
import FfCard from '../../../components/ui/FfCard.vue';
import FfField from '../../../components/ui/FfField.vue';
import FfNotice from '../../../components/ui/FfNotice.vue';
import FfTable, { type FfTableColumn } from '../../../components/ui/FfTable.vue';
import { productsInCategory } from '../counts';
import { moveDown, moveUp } from '../reorder';
import type { MenuConfigState } from '../useMenuConfig';

const props = defineProps<{ state: MenuConfigState }>();
const { menu, saving, error, notice, canManage, save } = props.state;

const categories = computed(() => menu.value?.categories ?? []);
const grids = computed(() => menu.value?.grids ?? []);
const gridName = (category: MenuCategory) =>
  grids.value.find((grid) => grid.id === category.gridId)?.name ?? '—';
const count = (category: MenuCategory) =>
  productsInCategory(menu.value?.products ?? [], category.id);

const columns = computed<FfTableColumn[]>(() => [
  { key: 'name', label: 'Nome' },
  { key: 'grid', label: 'Grade' },
  { key: 'products', label: 'Produtos', num: true },
  { key: 'active', label: 'Ativa' },
  ...(canManage.value ? [{ key: 'actions', label: 'Ações', srOnly: true }] : []),
]);

/** Sem grade vai como null: a API aceita null na troca. */
const NO_GRID = '';
const gridOptions = computed(() => [
  { value: NO_GRID, label: 'Sem tamanhos' },
  ...grids.value.map((grid) => ({ value: grid.id, label: grid.name })),
]);

const open = ref(false);
/** null: o diálogo está criando. */
const editing = shallowRef<MenuCategory | null>(null);
const name = ref('');
const gridId = ref(NO_GRID);
const nameError = ref<string | null>(null);
const gridLocked = computed(() => editing.value !== null && count(editing.value) > 0);

function openDialog(category?: MenuCategory) {
  // Um aviso de uma ação anterior não é deste diálogo.
  error.value = null;
  notice.value = null;
  editing.value = category ?? null;
  name.value = category?.name ?? '';
  gridId.value = category?.gridId ?? NO_GRID;
  nameError.value = null;
  open.value = true;
}

const ids = () => categories.value.map((category) => category.id);
const move = (list: string[]) => save(() => api.reorderMenuCategories(list));

const setActive = (category: MenuCategory, active: boolean) =>
  save(() => api.updateMenuCategory(category.id, { version: category.version, active }));

async function submit() {
  const text = name.value.trim();
  if (text.length < 1 || text.length > 40) {
    nameError.value = 'De 1 a 40 letras';
    return;
  }
  const original = editing.value;
  if (!original) {
    const created = { name: text, ...(gridId.value === NO_GRID ? {} : { gridId: gridId.value }) };
    if (await save(() => api.createMenuCategory(created))) open.value = false;
    return;
  }
  const nextGrid = gridId.value === NO_GRID ? null : gridId.value;
  const changes = {
    ...(text === original.name ? {} : { name: text }),
    ...(nextGrid === original.gridId ? {} : { gridId: nextGrid }),
  };
  if (
    Object.keys(changes).length === 0 ||
    (await save(() =>
      api.updateMenuCategory(original.id, { version: original.version, ...changes }),
    ))
  ) {
    open.value = false;
    return;
  }
  // Depois de um conflito, o diálogo passa a mostrar o que está gravado.
  const current = categories.value.find((category) => category.id === original.id);
  if (current && current.version !== original.version) openDialog(current);
}
</script>

<template>
  <EmptyState
    v-if="categories.length === 0"
    icon="category"
    title="Nenhuma categoria cadastrada"
    text="Crie a primeira categoria, como Pizzas ou Bebidas."
  >
    <FfButton v-if="canManage" icon="add" label="Nova categoria" @click="openDialog()" />
  </EmptyState>
  <FfCard
    v-else
    flush
    title="Categorias"
    description="A ordem aqui é a ordem da loja. A grade define os tamanhos dos produtos da categoria."
  >
    <template v-if="canManage" #actions>
      <FfButton icon="add" collapse label="Nova categoria" @click="openDialog()" />
    </template>
    <FfTable class="cfg-table" :columns="columns" label="Categorias">
      <tr
        v-for="(category, index) in categories"
        :key="category.id"
        :class="{ 'ff-table__click': canManage }"
        @click="canManage ? openDialog(category) : undefined"
      >
        <td data-label="Nome">{{ category.name }}</td>
        <td data-label="Grade">{{ gridName(category) }}</td>
        <td data-label="Produtos" class="ff-table__num">{{ count(category) }}</td>
        <td class="ff-table__ctl" @click.stop @keydown.stop>
          <q-toggle
            :model-value="category.active"
            color="primary"
            :aria-label="`${category.name}: ativa`"
            :disable="saving || !canManage"
            @update:model-value="(active: boolean) => setActive(category, active)"
          />
        </td>
        <td v-if="canManage" class="ff-table__actions" @click.stop @keydown.stop>
          <FfButton
            variant="text"
            icon="edit"
            icon-only
            :aria-label="`Editar ${category.name}`"
            @click="openDialog(category)"
          />
          <FfButton
            variant="text"
            icon="arrow_upward"
            icon-only
            :aria-label="`Subir ${category.name}`"
            :disable="saving || index === 0"
            @click="move(moveUp(ids(), index))"
          />
          <FfButton
            variant="text"
            icon="arrow_downward"
            icon-only
            :aria-label="`Descer ${category.name}`"
            :disable="saving || index === categories.length - 1"
            @click="move(moveDown(ids(), index))"
          />
        </td>
      </tr>
    </FfTable>
  </FfCard>

  <q-dialog v-model="open">
    <q-card class="dialog-card">
      <q-card-section>
        <h2 class="dialog-card__title">{{ editing ? 'Editar categoria' : 'Nova categoria' }}</h2>
      </q-card-section>
      <q-card-section class="dialog-card__body">
        <!-- Os avisos da página ficam atrás do diálogo: aparecem aqui também. -->
        <FfNotice v-if="notice" tone="attention">{{ notice }}</FfNotice>
        <FfNotice v-if="error" tone="error">{{ error }}</FfNotice>
        <form id="category-form" class="dialog-card__body" @submit.prevent="submit">
          <FfField v-model="name" label="Nome" :error="nameError" />
          <FfField
            label="Grade de tamanhos"
            :help="
              gridLocked
                ? 'A grade só muda enquanto a categoria não tem produtos'
                : 'Sem tamanhos: os produtos têm preço único ou variações'
            "
          >
            <template #default="{ id }">
              <q-select
                v-model="gridId"
                :for="id"
                :options="gridOptions"
                emit-value
                map-options
                outlined
                hide-bottom-space
                :disable="gridLocked"
              />
            </template>
          </FfField>
        </form>
      </q-card-section>
      <q-card-actions align="right" class="dialog-card__actions">
        <FfButton v-close-popup variant="secondary" label="Cancelar" />
        <FfButton type="submit" form="category-form" label="Salvar" :loading="saving" />
      </q-card-actions>
    </q-card>
  </q-dialog>
</template>

<style scoped>
/* No celular, as três ações (editar e as setas) ocupam mais que o lápis do kit:
   o toggle e o nome abrem espaço para elas. */
@media (max-width: 599px) {
  .cfg-table :deep(td.ff-table__ctl) {
    right: 150px;
  }

  .cfg-table :deep(td:first-child) {
    padding-right: 200px;
  }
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
</style>
