<script setup lang="ts">
import type { PizzaFlavor } from '@foodflow/contracts';
import { computed, reactive, ref, shallowRef } from 'vue';
import { api } from '../../../boot/api';
import ImageSlot from '../../../images/ImageSlot.vue';
import { photoLock } from '../../../images/photo-lock';
import {
  PICKER_START,
  flavorChanges,
  flavorFormErrors,
  flavorSections,
  toCreateFlavor,
  toFlavorForm,
} from '../flavor-form';
import type { PizzaCatalogState } from '../usePizzaCatalog';

const props = defineProps<{ state: PizzaCatalogState }>();
const { catalog, saving, error, notice, canManage, save } = props.state;

const sections = computed(() => (catalog.value ? flavorSections(catalog.value) : []));
const tierOptions = computed(() =>
  (catalog.value?.tiers ?? []).map((tier) => ({ value: tier.id, label: tier.name })),
);
const hasTier = computed(() => tierOptions.value.length > 0);

const open = ref(false);
/** null: o diálogo está criando. */
const editing = shallowRef<PizzaFlavor | null>(null);
const form = reactive(toFlavorForm());
/** Os erros só aparecem depois da primeira tentativa de salvar. */
const submitted = ref(false);
const errors = computed(() => (submitted.value ? flavorFormErrors(form) : {}));

function fill(flavor?: PizzaFlavor) {
  editing.value = flavor ?? null;
  submitted.value = false;
  Object.assign(form, toFlavorForm(flavor, catalog.value ?? undefined));
}

/** O sabor atual no catálogo: depois da foto, a cópia em `editing` fica velha. */
const currentFlavor = computed(
  () => catalog.value?.flavors.find((flavor) => flavor.id === editing.value?.id) ?? null,
);
// A foto soma 1 no version: só muda sem alteração pendente.
const lock = computed(() =>
  photoLock({
    creating: editing.value === null,
    dirty: editing.value !== null && flavorChanges(editing.value, form) !== null,
    noun: 'sabor',
  }),
);

/** Grava a foto e traz o sabor gravado de volta ao formulário (version novo). */
async function savePhoto(call: () => Promise<unknown>): Promise<boolean> {
  const ok = await save(call);
  const fresh = currentFlavor.value;
  if (ok && fresh) fill(fresh);
  return ok;
}

function openDialog(flavor?: PizzaFlavor) {
  // Um aviso de uma ação anterior não é deste diálogo.
  error.value = null;
  notice.value = null;
  fill(flavor);
  open.value = true;
}

const setActive = (flavor: PizzaFlavor, active: boolean) =>
  save(() => api.updatePizzaFlavor(flavor.id, { version: flavor.version, active }));

async function submit() {
  submitted.value = true;
  if (Object.keys(flavorFormErrors(form)).length > 0) return;
  const original = editing.value;
  if (!original) {
    if (await save(() => api.createPizzaFlavor(toCreateFlavor(form)))) open.value = false;
    return;
  }
  const changes = flavorChanges(original, form);
  if (!changes || (await save(() => api.updatePizzaFlavor(original.id, changes)))) {
    open.value = false;
    return;
  }
  // Depois de um conflito, o formulário passa a mostrar o que está gravado.
  const current = catalog.value?.flavors.find((flavor) => flavor.id === original.id);
  if (current && current.version !== original.version) fill(current);
}
</script>

<template>
  <div v-if="canManage" class="row items-center justify-end q-gutter-sm q-mb-md">
    <span v-if="!hasTier">Cadastre uma faixa de preço antes do primeiro sabor.</span>
    <q-btn
      color="primary"
      icon="add"
      label="Novo sabor"
      :disable="!hasTier"
      @click="openDialog()"
    />
  </div>

  <p v-if="sections.length === 0">Nenhum sabor cadastrado.</p>
  <section v-for="section in sections" :key="section.category">
    <h2 class="text-h6 q-mb-sm">{{ section.title }}</h2>
    <q-list bordered separator>
      <q-item v-for="{ flavor, tierName } in section.rows" :key="flavor.id">
        <q-item-section avatar>
          <span class="flavor-dot" :style="{ background: flavor.color ?? undefined }" />
        </q-item-section>
        <q-item-section>
          <q-item-label>
            {{ flavor.name }}
            <q-badge v-if="flavor.featured" color="amber-8" class="q-ml-sm" label="Destaque" />
          </q-item-label>
          <q-item-label caption>{{ tierName }}</q-item-label>
          <q-item-label v-if="flavor.description" caption lines="1">
            {{ flavor.description }}
          </q-item-label>
        </q-item-section>
        <q-item-section side>
          <q-toggle
            :model-value="flavor.active"
            label="Ativo"
            :aria-label="`${flavor.name}: ativo`"
            :disable="!canManage || saving"
            @update:model-value="(active: boolean) => setActive(flavor, active)"
          />
        </q-item-section>
        <q-item-section v-if="canManage" side>
          <q-btn
            flat
            round
            icon="edit"
            :aria-label="`Editar ${flavor.name}`"
            @click="openDialog(flavor)"
          />
        </q-item-section>
      </q-item>
    </q-list>
  </section>

  <q-dialog v-model="open">
    <q-card style="width: 480px; max-width: 100%">
      <q-card-section class="text-h6">
        {{ editing ? 'Editar sabor' : 'Novo sabor' }}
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
            v-model="form.description"
            label="Descrição"
            type="textarea"
            autogrow
            counter
            maxlength="300"
            :error="errors.description !== undefined"
            :error-message="errors.description"
          />
          <q-btn-toggle
            v-model="form.category"
            toggle-color="primary"
            aria-label="Categoria"
            :options="[
              { value: 'savory', label: 'Salgada' },
              { value: 'sweet', label: 'Doce' },
            ]"
          />
          <q-select
            v-model="form.tierId"
            label="Faixa"
            emit-value
            map-options
            :options="tierOptions"
            :error="errors.tierId !== undefined"
            :error-message="errors.tierId"
          />
          <div class="row items-center q-gutter-sm q-pb-sm">
            <span>Cor</span>
            <template v-if="form.color !== null">
              <input v-model="form.color" type="color" aria-label="Cor do sabor" />
              <span class="flavor-dot" :style="{ background: form.color }" />
              <q-btn flat dense label="Sem cor" @click="form.color = null" />
            </template>
            <q-btn v-else flat dense label="Escolher cor" @click="form.color = PICKER_START" />
            <span v-if="errors.color" class="text-negative">{{ errors.color }}</span>
          </div>
          <q-toggle v-model="form.featured" label="Destaque" />
          <q-input
            v-model.number="form.sort"
            label="Ordem"
            inputmode="numeric"
            :error="errors.sort !== undefined"
            :error-message="errors.sort"
          />
          <div class="row q-gutter-sm justify-end">
            <q-btn v-close-popup flat label="Cancelar" />
            <q-btn type="submit" color="primary" label="Salvar" :loading="saving" />
          </div>
        </q-form>
      </q-card-section>
      <q-card-section v-if="editing">
        <p v-if="lock" class="text-grey-8">{{ lock }}</p>
        <ImageSlot
          kind="photo"
          label="Foto"
          empty-label="Sem foto"
          :url="currentFlavor?.photoUrl ?? null"
          :can-manage="canManage && lock === null"
          :busy="saving || lock !== null"
          :confirm="(key) => savePhoto(() => api.putFlavorPhoto(editing!.id, { key }))"
          :remove="() => savePhoto(() => api.deleteFlavorPhoto(editing!.id))"
        />
      </q-card-section>
    </q-card>
  </q-dialog>
</template>
