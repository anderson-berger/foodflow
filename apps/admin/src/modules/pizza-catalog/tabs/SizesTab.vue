<script setup lang="ts">
import type { PizzaSize } from '@foodflow/contracts';
import { computed, reactive, ref, shallowRef } from 'vue';
import { api } from '../../../boot/api';
import EmptyState from '../../../components/EmptyState.vue';
import FfButton from '../../../components/ui/FfButton.vue';
import FfCard from '../../../components/ui/FfCard.vue';
import FfField from '../../../components/ui/FfField.vue';
import FfListRow from '../../../components/ui/FfListRow.vue';
import FfNotice from '../../../components/ui/FfNotice.vue';
import FfTag from '../../../components/ui/FfTag.vue';
import { sizeCaption, sizeChanges, sizeFormErrors, toSizeForm, toSizeInput } from '../size-form';
import type { PizzaCatalogState } from '../usePizzaCatalog';

const props = defineProps<{ state: PizzaCatalogState }>();
const { catalog, saving, error, notice, canManage, save } = props.state;

const open = ref(false);
/** null: o diálogo está criando. */
const editing = shallowRef<PizzaSize | null>(null);
const form = reactive(toSizeForm());
/** Os erros só aparecem depois da primeira tentativa de salvar. */
const submitted = ref(false);
const errors = computed(() => (submitted.value ? sizeFormErrors(form) : {}));
const FLAVOR_COUNTS = [1, 2, 3, 4];

function fill(size?: PizzaSize) {
  editing.value = size ?? null;
  submitted.value = false;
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
  submitted.value = true;
  if (Object.keys(sizeFormErrors(form)).length > 0) return;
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
  <div v-if="canManage" class="sizes__bar">
    <FfButton icon="add" label="Novo tamanho" @click="openDialog()" />
  </div>

  <EmptyState
    v-if="catalog?.sizes.length === 0"
    icon="straighten"
    title="Nenhum tamanho cadastrado"
    text="Cadastre o primeiro tamanho para poder definir os preços."
  />
  <FfCard v-else flush>
    <FfListRow
      v-for="size in catalog?.sizes"
      :key="size.id"
      :title="size.name"
      :subtitle="sizeCaption(size)"
      icon="straighten"
      @click="canManage ? openDialog(size) : undefined"
    >
      <template #meta>
        <FfTag
          :tone="size.active ? 'success' : 'neutral'"
          :label="size.active ? 'Ativo' : 'Inativo'"
        />
      </template>
      <template v-if="canManage" #actions>
        <q-toggle
          :model-value="size.active"
          color="primary"
          label="Ativo"
          :aria-label="`${size.name}: ativo`"
          :disable="saving"
          @update:model-value="(active: boolean) => setActive(size, active)"
        />
        <FfButton
          variant="text"
          icon="edit"
          icon-only
          :aria-label="`Editar ${size.name}`"
          @click="openDialog(size)"
        />
      </template>
    </FfListRow>
  </FfCard>

  <q-dialog v-model="open">
    <q-card class="dialog-card">
      <q-card-section>
        <h2 class="dialog-card__title">{{ editing ? 'Editar tamanho' : 'Novo tamanho' }}</h2>
      </q-card-section>
      <q-card-section class="dialog-card__body">
        <!-- Os avisos da página ficam atrás do diálogo: aparecem aqui também. -->
        <FfNotice v-if="notice" tone="attention">{{ notice }}</FfNotice>
        <FfNotice v-if="error" tone="error">{{ error }}</FfNotice>
        <FfNotice v-if="!editing">
          O tamanho nasce inativo. Ative depois de preencher os preços.
        </FfNotice>

        <form id="size-form" class="dialog-card__body" @submit.prevent="submit">
          <FfField v-model="form.name" label="Nome" :error="errors.name" />
          <FfField
            v-model="form.diameterCm"
            label="Diâmetro em cm (opcional)"
            inputmode="numeric"
            :error="errors.diameterCm"
          />
          <FfField
            v-model="form.slices"
            label="Fatias"
            inputmode="numeric"
            :error="errors.slices"
          />
          <FfField label="Sabores (máximo)">
            <template #default="{ id }">
              <q-select
                v-model="form.maxFlavors"
                :for="id"
                :options="FLAVOR_COUNTS"
                outlined
                hide-bottom-space
              />
            </template>
          </FfField>
          <FfField v-model="form.sort" label="Ordem" inputmode="numeric" :error="errors.sort" />
        </form>
      </q-card-section>
      <q-card-actions align="right" class="dialog-card__actions">
        <FfButton v-close-popup variant="secondary" label="Cancelar" />
        <FfButton type="submit" form="size-form" label="Salvar" :loading="saving" />
      </q-card-actions>
    </q-card>
  </q-dialog>
</template>

<style scoped>
.sizes__bar {
  display: flex;
  justify-content: flex-end;
  margin-bottom: 16px;
}

.dialog-card {
  width: min(440px, 92vw);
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
