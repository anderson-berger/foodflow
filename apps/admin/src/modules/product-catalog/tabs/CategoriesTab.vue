<script setup lang="ts">
import type { ProductCategory } from '@foodflow/contracts';
import { reactive, ref, watch } from 'vue';
import { api } from '../../../boot/api';
import { moveDown, moveUp } from '../reorder';
import type { ProductCatalogState } from '../useProductCatalog';

const props = defineProps<{ state: ProductCatalogState }>();
const { catalog, saving, error, canManage, save } = props.state;

/** O rascunho de cada linha; recomeça do gravado quando a versão muda. */
const drafts = reactive<Record<string, { version: number; name: string; active: boolean }>>({});
watch(
  catalog,
  (value) => {
    for (const category of value?.categories ?? []) {
      if (drafts[category.id]?.version === category.version) continue;
      const { version, name, active } = category;
      drafts[category.id] = { version, name, active };
    }
  },
  { immediate: true },
);

const newName = ref('');

const ids = () => catalog.value?.categories.map((category) => category.id) ?? [];
const move = (list: string[]) => save(() => api.reorderProductCategories(list));

function saveRow(category: ProductCategory) {
  const draft = drafts[category.id]!;
  const name = draft.name.trim();
  if (name === '') {
    error.value = 'Informe o nome';
    return;
  }
  const changes = {
    ...(name !== category.name && { name }),
    ...(draft.active !== category.active && { active: draft.active }),
  };
  if (Object.keys(changes).length === 0) return;
  void save(() =>
    api.updateProductCategory(category.id, { version: category.version, ...changes }),
  );
}

async function create() {
  const name = newName.value.trim();
  if (name === '') {
    error.value = 'Informe o nome';
    return;
  }
  if (await save(() => api.createProductCategory({ name }))) newName.value = '';
}
</script>

<template>
  <p v-if="catalog?.categories.length === 0">Nenhuma categoria cadastrada.</p>
  <q-list v-else bordered separator>
    <q-item v-for="(category, index) in catalog?.categories" :key="category.id">
      <q-item-section>
        <q-input
          v-model="drafts[category.id]!.name"
          dense
          label="Nome"
          :disable="!canManage || saving"
          @keyup.enter="saveRow(category)"
        />
      </q-item-section>
      <q-item-section side>
        <q-toggle
          v-model="drafts[category.id]!.active"
          label="Ativa"
          :aria-label="`${category.name}: ativa`"
          :disable="!canManage || saving"
        />
      </q-item-section>
      <q-item-section v-if="canManage" side>
        <q-btn
          color="primary"
          dense
          label="Salvar"
          :aria-label="`Salvar ${category.name}`"
          :disable="saving"
          @click="saveRow(category)"
        />
      </q-item-section>
      <q-item-section v-if="canManage" side>
        <div class="row no-wrap">
          <q-btn
            flat
            round
            dense
            icon="arrow_upward"
            :aria-label="`Subir ${category.name}`"
            :disable="saving || index === 0"
            @click="move(moveUp(ids(), index))"
          />
          <q-btn
            flat
            round
            dense
            icon="arrow_downward"
            :aria-label="`Descer ${category.name}`"
            :disable="saving || index === (catalog?.categories.length ?? 0) - 1"
            @click="move(moveDown(ids(), index))"
          />
        </div>
      </q-item-section>
    </q-item>
  </q-list>

  <div v-if="canManage" class="row items-center q-gutter-sm q-mt-md">
    <q-input
      v-model="newName"
      dense
      outlined
      label="Nova categoria"
      :disable="saving"
      @keyup.enter="create"
    />
    <q-btn color="primary" icon="add" label="Criar" :disable="saving" @click="create" />
  </div>
</template>
