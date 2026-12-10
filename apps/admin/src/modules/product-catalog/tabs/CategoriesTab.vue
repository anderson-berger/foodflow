<script setup lang="ts">
import type { ProductCategory } from '@foodflow/contracts';
import { computed, ref, shallowRef } from 'vue';
import { api } from '../../../boot/api';
import EmptyState from '../../../components/EmptyState.vue';
import FfButton from '../../../components/ui/FfButton.vue';
import FfCard from '../../../components/ui/FfCard.vue';
import FfField from '../../../components/ui/FfField.vue';
import FfListRow from '../../../components/ui/FfListRow.vue';
import FfNotice from '../../../components/ui/FfNotice.vue';
import { moveDown, moveUp } from '../reorder';
import type { ProductCatalogState } from '../useProductCatalog';

const props = defineProps<{ state: ProductCatalogState }>();
const { catalog, saving, error, notice, canManage, save } = props.state;

const categories = computed(() => catalog.value?.categories ?? []);
const productCount = (category: ProductCategory) =>
  catalog.value?.products.filter((product) => product.categoryId === category.id).length ?? 0;
const countText = (category: ProductCategory) => {
  const count = productCount(category);
  return count === 1 ? '1 produto' : `${count} produtos`;
};

const open = ref(false);
/** null: o diálogo está criando. */
const editing = shallowRef<ProductCategory | null>(null);
const name = ref('');
const nameError = ref<string | null>(null);

function openDialog(category?: ProductCategory) {
  // Um aviso de uma ação anterior não é deste diálogo.
  error.value = null;
  notice.value = null;
  editing.value = category ?? null;
  name.value = category?.name ?? '';
  nameError.value = null;
  open.value = true;
}

const ids = () => categories.value.map((category) => category.id);
const move = (list: string[]) => save(() => api.reorderProductCategories(list));

const setActive = (category: ProductCategory, active: boolean) =>
  save(() => api.updateProductCategory(category.id, { version: category.version, active }));

async function submit() {
  const text = name.value.trim();
  if (text === '') {
    nameError.value = 'Informe o nome';
    return;
  }
  const original = editing.value;
  if (!original) {
    if (await save(() => api.createProductCategory({ name: text }))) open.value = false;
    return;
  }
  if (
    text === original.name ||
    (await save(() =>
      api.updateProductCategory(original.id, { version: original.version, name: text }),
    ))
  ) {
    open.value = false;
    return;
  }
  // Depois de um conflito, o campo passa a mostrar o que está gravado.
  const current = categories.value.find((category) => category.id === original.id);
  if (current && current.version !== original.version) openDialog(current);
}
</script>

<template>
  <EmptyState
    v-if="categories.length === 0"
    icon="category"
    title="Nenhuma categoria cadastrada"
    text="Crie a primeira categoria, como Bebidas ou Sobremesas."
  >
    <FfButton v-if="canManage" icon="add" label="Nova categoria" @click="openDialog()" />
  </EmptyState>
  <FfCard v-else flush title="Categorias">
    <template v-if="canManage" #actions>
      <FfButton icon="add" collapse label="Nova categoria" @click="openDialog()" />
    </template>
    <FfListRow
      v-for="(category, index) in categories"
      :key="category.id"
      :title="category.name"
      :subtitle="countText(category)"
      icon="category"
      @click="canManage ? openDialog(category) : undefined"
    >
      <template v-if="canManage" #actions>
        <q-toggle
          :model-value="category.active"
          color="primary"
          label="Ativa"
          :aria-label="`${category.name}: ativa`"
          :disable="saving"
          @update:model-value="(active: boolean) => setActive(category, active)"
        />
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
      </template>
    </FfListRow>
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
