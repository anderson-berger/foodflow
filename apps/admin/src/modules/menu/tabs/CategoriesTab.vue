<script setup lang="ts">
// Molde: modules/product-catalog/tabs/CategoriesTab.vue, em tabela e com a grade.
import type { MenuCategory } from '@foodflow/contracts';
import { computed, ref, shallowRef, watch } from 'vue';
import { api } from '../../../boot/api';
import EmptyState from '../../../components/EmptyState.vue';
import FfCard from '../../../components/ui/FfCard.vue';
import FfField from '../../../components/ui/FfField.vue';
import FfNotice from '../../../components/ui/FfNotice.vue';
import FfTable, { type FfTableColumn } from '../../../components/ui/FfTable.vue';
import { productsInCategory } from '../counts';
import { groupsForCategory } from '../option-form';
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
/** Os grupos de adicionais ligados, na ordem da ligação. */
const linkedIds = ref<string[]>([]);
const groups = computed(() => menu.value?.optionGroups ?? []);
/** Os grupos que a categoria aceita, pela grade escolhida no diálogo (C4). */
const allowedGroups = computed(() =>
  groupsForCategory(groups.value, gridId.value === NO_GRID ? null : gridId.value),
);
const groupOptions = computed(() =>
  allowedGroups.value.map((group) => ({
    value: group.id,
    label: group.active ? group.name : `${group.name} (inativo)`,
  })),
);
const groupLabel = (id: string) => groupOptions.value.find((o) => o.value === id)?.label ?? id;
const sameIds = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((id, index) => id === b[index]);

/** Trocar a grade tira da seleção o que a nova grade não aceita. */
watch(allowedGroups, (allowed) => {
  const keep = new Set(allowed.map((group) => group.id));
  linkedIds.value = linkedIds.value.filter((id) => keep.has(id));
});
const gridLocked = computed(() => editing.value !== null && count(editing.value) > 0);

function openDialog(category?: MenuCategory) {
  // Um aviso de uma ação anterior não é deste diálogo.
  error.value = null;
  notice.value = null;
  editing.value = category ?? null;
  name.value = category?.name ?? '';
  gridId.value = category?.gridId ?? NO_GRID;
  linkedIds.value = [...(category?.optionGroupIds ?? [])];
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
    const links = [...linkedIds.value];
    const done = await save(async () => {
      const category = await api.createMenuCategory(created);
      if (links.length > 0) await api.setMenuCategoryOptionGroups(category.id, { groupIds: links });
    });
    if (done) open.value = false;
    return;
  }
  const nextGrid = gridId.value === NO_GRID ? null : gridId.value;
  const changes = {
    ...(text === original.name ? {} : { name: text }),
    ...(nextGrid === original.gridId ? {} : { gridId: nextGrid }),
  };
  const links = [...linkedIds.value];
  const linksChanged = !sameIds(links, original.optionGroupIds);
  if (
    (Object.keys(changes).length === 0 && !linksChanged) ||
    (await save(async () => {
      if (Object.keys(changes).length > 0) {
        await api.updateMenuCategory(original.id, { version: original.version, ...changes });
      }
      // Depois do PATCH: a grade nova já vale quando os grupos são conferidos.
      if (linksChanged) await api.setMenuCategoryOptionGroups(original.id, { groupIds: links });
    }))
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
    <q-btn
      class="ff-btn"
      v-if="canManage"
      icon="add"
      label="Nova categoria"
      @click="openDialog()"
      color="primary"
      unelevated
      no-caps
    />
  </EmptyState>
  <FfCard
    v-else
    flush
    title="Categorias"
    description="A ordem aqui é a ordem da loja. A grade define os tamanhos dos produtos da categoria."
  >
    <template v-if="canManage" #actions>
      <q-btn
        class="ff-btn ff-tap"
        icon="add"
        @click="openDialog()"
        color="primary"
        unelevated
        no-caps
        :label="$q.screen.lt.sm ? undefined : 'Nova categoria'"
        :round="$q.screen.lt.sm"
        aria-label="Nova categoria"
      />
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
          <q-btn
            class="ff-btn"
            icon="edit"
            :aria-label="`Editar ${category.name}`"
            @click="openDialog(category)"
            flat
            no-caps
            round
          />
          <q-btn
            class="ff-btn"
            icon="arrow_upward"
            :aria-label="`Subir ${category.name}`"
            :disable="saving || index === 0"
            @click="move(moveUp(ids(), index))"
            flat
            no-caps
            round
          />
          <q-btn
            class="ff-btn"
            icon="arrow_downward"
            :aria-label="`Descer ${category.name}`"
            :disable="saving || index === categories.length - 1"
            @click="move(moveDown(ids(), index))"
            flat
            no-caps
            round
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
          <FfField
            label="Adicionais"
            :help="
              groupOptions.length === 0
                ? 'Nenhum grupo serve para esta categoria. Crie um na aba Adicionais.'
                : 'Os grupos aparecem em todos os produtos da categoria, nesta ordem'
            "
          >
            <template #default="{ id }">
              <q-select
                v-model="linkedIds"
                :for="id"
                :options="groupOptions"
                multiple
                use-chips
                emit-value
                map-options
                outlined
                hide-bottom-space
                :disable="groupOptions.length === 0"
              />
            </template>
          </FfField>
          <ol v-if="linkedIds.length > 0" class="cat-links" aria-label="Ordem dos adicionais">
            <li v-for="(groupId, index) in linkedIds" :key="groupId" class="cat-links__row">
              <span class="cat-links__name">{{ groupLabel(groupId) }}</span>
              <q-btn
                class="ff-btn"
                icon="arrow_upward"
                :aria-label="`Subir ${groupLabel(groupId)}`"
                :disable="index === 0"
                @click="linkedIds = moveUp(linkedIds, index)"
                flat
                no-caps
                round
              />
              <q-btn
                class="ff-btn"
                icon="arrow_downward"
                :aria-label="`Descer ${groupLabel(groupId)}`"
                :disable="index === linkedIds.length - 1"
                @click="linkedIds = moveDown(linkedIds, index)"
                flat
                no-caps
                round
              />
            </li>
          </ol>
        </form>
      </q-card-section>
      <q-card-actions align="right" class="dialog-card__actions">
        <q-btn class="ff-btn" v-close-popup label="Cancelar" outline no-caps />
        <q-btn
          class="ff-btn"
          type="submit"
          form="category-form"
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

.cat-links {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 0;
  margin: 0;
  list-style: none;
}

.cat-links__row {
  display: flex;
  align-items: center;
  gap: 4px;
}

.cat-links__name {
  flex: 1;
  min-width: 0;
  font-size: 14px;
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
