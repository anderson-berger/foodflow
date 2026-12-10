<script setup lang="ts">
import type { PizzaSize } from '@foodflow/contracts';
import { computed, reactive, ref, shallowRef } from 'vue';
import { api } from '../../../boot/api';
import EmptyState from '../../../components/EmptyState.vue';
import FfButton from '../../../components/ui/FfButton.vue';
import FfCard from '../../../components/ui/FfCard.vue';
import FfField from '../../../components/ui/FfField.vue';
import FfNotice from '../../../components/ui/FfNotice.vue';
import FfTable, { type FfTableColumn } from '../../../components/ui/FfTable.vue';
import FfTag from '../../../components/ui/FfTag.vue';
import { sizeChanges, sizeFormErrors, toSizeForm, toSizeInput } from '../size-form';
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
const columns = computed<FfTableColumn[]>(() => [
  { key: 'name', label: 'Nome' },
  { key: 'diameter', label: 'Diâmetro', num: true },
  { key: 'slices', label: 'Fatias', num: true },
  { key: 'flavors', label: 'Sabores', num: true },
  ...(canManage.value
    ? [
        { key: 'active', label: 'Ativo' },
        { key: 'actions', label: 'Ações', srOnly: true },
      ]
    : [{ key: 'status', label: 'Situação' }]),
]);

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
  <EmptyState
    v-if="catalog?.sizes.length === 0"
    icon="straighten"
    title="Nenhum tamanho cadastrado"
    text="Cadastre o primeiro tamanho para poder definir os preços."
  >
    <FfButton v-if="canManage" icon="add" label="Novo tamanho" @click="openDialog()" />
  </EmptyState>
  <FfCard
    v-else
    flush
    title="Tamanhos"
    description="A ordem aqui é a ordem da loja."
    class="sizes__card"
  >
    <template v-if="canManage" #actions>
      <FfButton icon="add" collapse label="Novo tamanho" @click="openDialog()" />
    </template>
    <FfTable :columns="columns" label="Tamanhos">
      <tr
        v-for="size in catalog?.sizes"
        :key="size.id"
        :class="{ 'ff-table__click': canManage }"
        @click="canManage ? openDialog(size) : undefined"
      >
        <td data-label="Nome">{{ size.name }}</td>
        <td data-label="Diâmetro" class="ff-table__num">
          {{ size.diameterCm === null ? '—' : `${size.diameterCm} cm` }}
        </td>
        <td data-label="Fatias" class="ff-table__num">{{ size.slices }}</td>
        <td data-label="Sabores" class="ff-table__num">
          {{ size.maxFlavors > 1 ? `até ${size.maxFlavors}` : '1' }}
        </td>
        <td v-if="!canManage" data-label="Situação">
          <FfTag
            :tone="size.active ? 'success' : 'neutral'"
            :label="size.active ? 'Ativo' : 'Inativo'"
          />
        </td>
        <template v-else>
          <td class="ff-table__ctl" @click.stop @keydown.stop>
            <q-toggle
              :model-value="size.active"
              color="primary"
              :aria-label="`${size.name}: ativo`"
              :disable="saving"
              @update:model-value="(active: boolean) => setActive(size, active)"
            />
          </td>
          <td class="ff-table__actions" @click.stop @keydown.stop>
            <FfButton
              variant="text"
              icon="edit"
              icon-only
              :aria-label="`Editar ${size.name}`"
              @click="openDialog(size)"
            />
          </td>
        </template>
      </tr>
    </FfTable>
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
