<script setup lang="ts">
import type { PizzaSize } from '@foodflow/contracts';
import { reactive, ref, shallowRef } from 'vue';
import { api } from '../../../boot/api';
import { SIZE_RULES, sizeCaption, sizeChanges, toSizeForm, toSizeInput } from '../size-form';
import type { PizzaCatalogState } from '../usePizzaCatalog';

const props = defineProps<{ state: PizzaCatalogState }>();
const { catalog, saving, error, notice, canManage, save } = props.state;

const open = ref(false);
/** null: o diálogo está criando. */
const editing = shallowRef<PizzaSize | null>(null);
const form = reactive(toSizeForm());

function fill(size?: PizzaSize) {
  editing.value = size ?? null;
  Object.assign(form, toSizeForm(size, catalog.value?.sizes));
}

function openDialog(size?: PizzaSize) {
  // Um aviso de uma ação anterior não é deste diálogo.
  error.value = null;
  notice.value = null;
  fill(size);
  open.value = true;
}

const setActive = (size: PizzaSize, active: boolean) =>
  save(() => api.updatePizzaSize(size.id, { version: size.version, active }));

async function submit() {
  const original = editing.value;
  if (!original) {
    if (await save(() => api.createPizzaSize(toSizeInput(form)))) open.value = false;
    return;
  }
  const changes = sizeChanges(original, form);
  if (!changes || (await save(() => api.updatePizzaSize(original.id, changes)))) {
    open.value = false;
    return;
  }
  // Depois de um conflito, o formulário passa a mostrar o que está gravado.
  const current = catalog.value?.sizes.find((size) => size.id === original.id);
  if (current && current.version !== original.version) fill(current);
}
</script>

<template>
  <div v-if="canManage" class="row justify-end q-mb-md">
    <q-btn color="primary" icon="add" label="Novo tamanho" @click="openDialog()" />
  </div>

  <p v-if="catalog?.sizes.length === 0">Nenhum tamanho cadastrado.</p>
  <q-list v-else bordered separator>
    <q-item v-for="size in catalog?.sizes" :key="size.id">
      <q-item-section>
        <q-item-label>{{ size.name }}</q-item-label>
        <q-item-label caption>{{ sizeCaption(size) }}</q-item-label>
      </q-item-section>
      <q-item-section side>
        <q-toggle
          :model-value="size.active"
          label="Ativo"
          :aria-label="`${size.name}: ativo`"
          :disable="!canManage || saving"
          @update:model-value="(active: boolean) => setActive(size, active)"
        />
      </q-item-section>
      <q-item-section v-if="canManage" side>
        <q-btn
          flat
          round
          icon="edit"
          :aria-label="`Editar ${size.name}`"
          @click="openDialog(size)"
        />
      </q-item-section>
    </q-item>
  </q-list>

  <q-dialog v-model="open">
    <q-card style="width: 420px; max-width: 100%">
      <q-card-section class="text-h6">
        {{ editing ? 'Editar tamanho' : 'Novo tamanho' }}
      </q-card-section>
      <q-card-section>
        <!-- Os avisos da página ficam atrás do diálogo: aparecem aqui também. -->
        <q-banner v-if="notice" class="bg-orange-1 q-mb-md" role="alert">{{ notice }}</q-banner>
        <q-banner v-if="error" class="bg-red-1 text-negative q-mb-md" role="alert">
          {{ error }}
        </q-banner>
        <p v-if="!editing">O tamanho nasce inativo. Ative depois de preencher os preços.</p>

        <q-form class="column q-gutter-y-sm" @submit="submit">
          <q-input v-model="form.name" label="Nome" :rules="SIZE_RULES.name" />
          <q-input
            v-model="form.diameterCm"
            label="Diâmetro em cm (opcional)"
            inputmode="numeric"
            :rules="SIZE_RULES.diameterCm"
          />
          <q-input
            v-model="form.slices"
            label="Fatias"
            inputmode="numeric"
            :rules="SIZE_RULES.slices"
          />
          <q-select v-model="form.maxFlavors" label="Sabores (máximo)" :options="[1, 2, 3, 4]" />
          <q-input v-model="form.sort" label="Ordem" inputmode="numeric" :rules="SIZE_RULES.sort" />
          <div class="row q-gutter-sm justify-end">
            <q-btn v-close-popup flat label="Cancelar" />
            <q-btn type="submit" color="primary" label="Salvar" :loading="saving" />
          </div>
        </q-form>
      </q-card-section>
    </q-card>
  </q-dialog>
</template>
