<script setup lang="ts">
import type { PizzaFlavor } from '@foodflow/contracts';
import { computed, reactive, ref, shallowRef } from 'vue';
import { api } from '../../../boot/api';
import EmptyState from '../../../components/EmptyState.vue';
import FfButton from '../../../components/ui/FfButton.vue';
import FfCard from '../../../components/ui/FfCard.vue';
import FfField from '../../../components/ui/FfField.vue';
import FfListRow from '../../../components/ui/FfListRow.vue';
import FfNotice from '../../../components/ui/FfNotice.vue';
import FfOptionCards from '../../../components/ui/FfOptionCards.vue';
import FfSwitchRow from '../../../components/ui/FfSwitchRow.vue';
import FfTabs from '../../../components/ui/FfTabs.vue';
import FfTag from '../../../components/ui/FfTag.vue';
import ImageSlot from '../../../images/ImageSlot.vue';
import { photoLock } from '../../../images/photo-lock';
import {
  PICKER_START,
  flavorChanges,
  flavorFormErrors,
  toCreateFlavor,
  toFlavorForm,
} from '../flavor-form';
import { flavorFilters, flavorRows, type FlavorFilter } from '../flavor-list';
import type { PizzaCatalogState } from '../usePizzaCatalog';

const props = defineProps<{ state: PizzaCatalogState }>();
const { catalog, saving, error, notice, canManage, save } = props.state;

const filter = ref<FlavorFilter>('all');
const filters = computed(() => (catalog.value ? flavorFilters(catalog.value) : []));
// Se a categoria escolhida esvaziar, a lista volta a mostrar tudo.
const activeFilter = computed(() =>
  filters.value.some((entry) => entry.value === filter.value) ? filter.value : 'all',
);
const rows = computed(() => (catalog.value ? flavorRows(catalog.value, activeFilter.value) : []));
const CATEGORIES = [
  { value: 'savory', title: 'Salgada' },
  { value: 'sweet', title: 'Doce' },
];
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
  <div class="flavors__bar">
    <FfTabs
      v-if="filters.length > 2"
      v-model="filter"
      variant="pill"
      :tabs="filters"
      label="Filtrar sabores por categoria"
    />
    <span v-else class="flavors__spacer" />
    <div v-if="canManage" class="flavors__new">
      <span v-if="!hasTier" class="flavors__hint">
        Cadastre uma faixa de preço antes do primeiro sabor.
      </span>
      <FfButton icon="add" label="Novo sabor" :disable="!hasTier" @click="openDialog()" />
    </div>
  </div>

  <EmptyState
    v-if="rows.length === 0"
    icon="local_pizza"
    title="Nenhum sabor cadastrado"
    text="Cadastre o primeiro sabor para ele aparecer na loja."
  />
  <FfCard v-else flush>
    <FfListRow
      v-for="{ flavor, tierName, status } in rows"
      :key="flavor.id"
      :title="flavor.name"
      :subtitle="flavor.description || undefined"
      :photo-url="flavor.photoUrl"
      icon="local_pizza"
      @click="canManage ? openDialog(flavor) : undefined"
    >
      <template #meta>
        <FfTag v-if="flavor.featured" tone="primary" label="Destaque" />
        <FfTag v-if="tierName" tone="neutral" :label="tierName" />
        <FfTag :tone="status.tone" :label="status.label" />
      </template>
      <template v-if="canManage" #actions>
        <q-toggle
          :model-value="flavor.active"
          color="primary"
          label="Ativo"
          :aria-label="`${flavor.name}: ativo`"
          :disable="saving"
          @update:model-value="(active: boolean) => setActive(flavor, active)"
        />
        <FfButton
          variant="text"
          icon="edit"
          icon-only
          :aria-label="`Editar ${flavor.name}`"
          @click="openDialog(flavor)"
        />
      </template>
    </FfListRow>
  </FfCard>

  <q-dialog v-model="open">
    <q-card class="dialog-card">
      <q-card-section>
        <h2 class="dialog-card__title">{{ editing ? 'Editar sabor' : 'Novo sabor' }}</h2>
      </q-card-section>
      <q-card-section class="dialog-card__body">
        <!-- Os avisos da página ficam atrás do diálogo: aparecem aqui também. -->
        <FfNotice v-if="notice" tone="attention">{{ notice }}</FfNotice>
        <FfNotice v-if="error" tone="error">{{ error }}</FfNotice>

        <form id="flavor-form" class="dialog-card__body" @submit.prevent="submit">
          <FfField v-model="form.name" label="Nome" :error="errors.name" />
          <FfField
            label="Descrição"
            help="Os ingredientes, até 300 letras."
            :error="errors.description"
          >
            <template #default="{ id }">
              <q-input
                :for="id"
                v-model="form.description"
                type="textarea"
                outlined
                autogrow
                maxlength="300"
                :error="errors.description !== undefined"
                hide-bottom-space
              />
            </template>
          </FfField>
          <FfOptionCards
            v-model="form.category"
            label="Categoria"
            show-label
            :options="CATEGORIES"
          />
          <FfField label="Faixa" :error="errors.tierId">
            <template #default="{ id }">
              <q-select
                :for="id"
                v-model="form.tierId"
                outlined
                emit-value
                map-options
                :options="tierOptions"
                :error="errors.tierId !== undefined"
                hide-bottom-space
              />
            </template>
          </FfField>
          <div class="flavors__color">
            <span class="flavors__color-label">Cor</span>
            <template v-if="form.color !== null">
              <input v-model="form.color" type="color" aria-label="Cor do sabor" />
              <FfButton variant="text" compact label="Sem cor" @click="form.color = null" />
            </template>
            <FfButton
              v-else
              variant="text"
              compact
              label="Escolher cor"
              @click="form.color = PICKER_START"
            />
            <span v-if="errors.color" class="flavors__error">{{ errors.color }}</span>
          </div>
          <FfSwitchRow v-model="form.featured" title="Destaque" help="Aparece primeiro na loja." />
          <FfField label="Ordem" :error="errors.sort">
            <template #default="{ id }">
              <q-input
                :for="id"
                v-model.number="form.sort"
                outlined
                inputmode="numeric"
                :error="errors.sort !== undefined"
                hide-bottom-space
              />
            </template>
          </FfField>
        </form>

        <div v-if="editing" class="flavors__photo">
          <p v-if="lock" class="flavors__hint">{{ lock }}</p>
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
        </div>
      </q-card-section>
      <q-card-actions align="right" class="dialog-card__actions">
        <FfButton v-close-popup variant="secondary" label="Cancelar" />
        <FfButton type="submit" form="flavor-form" label="Salvar" :loading="saving" />
      </q-card-actions>
    </q-card>
  </q-dialog>
</template>

<style scoped>
.flavors__bar {
  display: flex;
  flex-wrap: wrap;
  gap: 12px 16px;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 16px;
}

.flavors__spacer {
  flex: 1;
}

.flavors__new {
  display: flex;
  gap: 12px;
  align-items: center;
}

.flavors__hint {
  margin: 0 0 8px;
  font-size: 13px;
  color: var(--ff-text-3);
}

.flavors__new .flavors__hint {
  margin: 0;
}

.flavors__photo :deep(h2) {
  margin: 0 0 8px;
  font-family: 'DM Sans Variable', system-ui, sans-serif;
  font-size: 17px;
  font-weight: 700;
  line-height: 1.3;
}

.flavors__color {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 12px;
  align-items: center;
}

.flavors__color-label {
  font-size: 13px;
  font-weight: 600;
  color: var(--ff-text-secondary);
}

.flavors__error {
  font-size: 13px;
  color: var(--ff-error);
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
