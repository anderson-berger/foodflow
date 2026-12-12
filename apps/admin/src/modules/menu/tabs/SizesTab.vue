<script setup lang="ts">
// Molde: modules/pizza-catalog/tabs/SizesTab.vue (tabela e diálogo) e RulesTab.vue (regras da grade).
import type { MenuGrid, MenuSize } from '@foodflow/contracts';
import { computed, reactive, ref, shallowRef } from 'vue';
import { api } from '../../../boot/api';
import EmptyState from '../../../components/EmptyState.vue';
import FfCard from '../../../components/ui/FfCard.vue';
import FfNotice from '../../../components/ui/FfNotice.vue';
import FfOptionCards from '../../../components/ui/FfOptionCards.vue';
import FfTable, { type FfTableColumn } from '../../../components/ui/FfTable.vue';
import {
  FRACTION_PRICING,
  PRICING_RULES,
  gridChanges,
  gridFormErrors,
  gridSummary,
  toGridForm,
  toGridInput,
} from '../grid-form';
import { moveDown, moveUp } from '../reorder';
import {
  MAX_PARTS_OPTIONS,
  maxPartsHelp,
  sizeChanges,
  sizeFormErrors,
  toSizeForm,
  toSizeInput,
} from '../size-form';
import type { MenuConfigState } from '../useMenuConfig';

const props = defineProps<{ state: MenuConfigState }>();
const { menu, saving, error, notice, canManage, save } = props.state;

const grids = computed(() => menu.value?.grids ?? []);
const columns = computed<FfTableColumn[]>(() => [
  { key: 'name', label: 'Nome' },
  { key: 'diameter', label: 'Diâmetro (cm)', num: true },
  { key: 'slices', label: 'Fatias', num: true },
  { key: 'maxParts', label: 'Máx. de partes', num: true },
  { key: 'active', label: 'Ativo' },
  ...(canManage.value ? [{ key: 'actions', label: 'Ações', srOnly: true }] : []),
]);

// Os avisos da página ficam atrás dos diálogos: um aviso de ação anterior não é deles.
function clearMessages() {
  error.value = null;
  notice.value = null;
}

// Diálogo do tamanho
const sizeOpen = ref(false);
/** O tamanho em edição; null: criando em `sizeGrid`. */
const editingSize = shallowRef<MenuSize | null>(null);
const sizeGrid = shallowRef<MenuGrid | null>(null);
const sizeForm = reactive(toSizeForm());
const sizeSubmitted = ref(false);
const sizeErrors = computed(() => (sizeSubmitted.value ? sizeFormErrors(sizeForm) : {}));

function fillSize(grid: MenuGrid, size?: MenuSize) {
  sizeGrid.value = grid;
  editingSize.value = size ?? null;
  sizeSubmitted.value = false;
  Object.assign(sizeForm, toSizeForm(size));
}

function openSize(grid: MenuGrid, size?: MenuSize) {
  clearMessages();
  fillSize(grid, size);
  sizeOpen.value = true;
}

const setActive = (size: MenuSize, active: boolean) =>
  save(() => api.updateMenuSize(size.id, { version: size.version, active }));

const sizeIds = (grid: MenuGrid) => grid.sizes.map((size) => size.id);
const moveSize = (grid: MenuGrid, list: string[]) =>
  save(() => api.reorderMenuSizes(grid.id, list));

async function submitSize() {
  sizeSubmitted.value = true;
  const grid = sizeGrid.value;
  if (!grid || Object.keys(sizeFormErrors(sizeForm)).length > 0) return;
  const original = editingSize.value;
  if (!original) {
    const input = { gridId: grid.id, ...toSizeInput(sizeForm) };
    if (await save(() => api.createMenuSize(input))) sizeOpen.value = false;
    return;
  }
  const changes = sizeChanges(original, sizeForm);
  if (!changes || (await save(() => api.updateMenuSize(original.id, changes)))) {
    sizeOpen.value = false;
    return;
  }
  // Depois de um conflito, o formulário passa a mostrar o que está gravado.
  const current = menu.value?.grids.flatMap((g) => g.sizes).find((s) => s.id === original.id);
  if (current && current.version !== original.version) fillSize(grid, current);
}

// Diálogo da grade
const gridOpen = ref(false);
/** null: o diálogo está criando. */
const editingGrid = shallowRef<MenuGrid | null>(null);
const gridForm = reactive(toGridForm());
const gridSubmitted = ref(false);
const gridErrors = computed(() => (gridSubmitted.value ? gridFormErrors(gridForm) : {}));

function fillGrid(grid?: MenuGrid) {
  editingGrid.value = grid ?? null;
  gridSubmitted.value = false;
  Object.assign(gridForm, toGridForm(grid));
}

function openGrid(grid?: MenuGrid) {
  clearMessages();
  fillGrid(grid);
  gridOpen.value = true;
}

const gridIds = () => grids.value.map((grid) => grid.id);

async function submitGrid() {
  gridSubmitted.value = true;
  if (Object.keys(gridFormErrors(gridForm)).length > 0) return;
  const original = editingGrid.value;
  if (!original) {
    if (await save(() => api.createMenuGrid(toGridInput(gridForm)))) gridOpen.value = false;
    return;
  }
  const changes = gridChanges(original, gridForm);
  if (!changes || (await save(() => api.updateMenuGrid(original.id, changes)))) {
    gridOpen.value = false;
    return;
  }
  const current = grids.value.find((grid) => grid.id === original.id);
  if (current && current.version !== original.version) fillGrid(current);
}
</script>

<template>
  <EmptyState
    v-if="grids.length === 0"
    icon="straighten"
    title="Nenhuma grade de tamanhos"
    text="A grade reúne os tamanhos e as regras de divisão, como a das pizzas."
  >
    <q-btn
      v-if="canManage"
      icon="add"
      label="Nova grade"
      @click="openGrid()"
      color="primary"
      unelevated
      no-caps
    />
  </EmptyState>
  <template v-else>
    <div class="sizes__top">
      <p class="sizes__intro">
        Cada grade reúne os tamanhos e as regras de divisão. A categoria escolhe a grade.
      </p>
      <q-btn
        class="ff-tap"
        v-if="canManage"
        icon="add"
        @click="openGrid()"
        outline
        no-caps
        :label="$q.screen.lt.sm ? undefined : 'Nova grade'"
        :round="$q.screen.lt.sm"
        aria-label="Nova grade"
      />
    </div>
    <FfCard
      v-for="(grid, gridIndex) in grids"
      :key="grid.id"
      flush
      :title="grid.name"
      :description="gridSummary(grid)"
    >
      <template v-if="canManage" #actions>
        <q-btn
          v-if="grids.length > 1"
          icon="arrow_upward"
          :aria-label="`Subir a grade ${grid.name}`"
          :disable="saving || gridIndex === 0"
          @click="save(() => api.reorderMenuGrids(moveUp(gridIds(), gridIndex)))"
          flat
          no-caps
          round
        />
        <q-btn
          v-if="grids.length > 1"
          icon="arrow_downward"
          :aria-label="`Descer a grade ${grid.name}`"
          :disable="saving || gridIndex === grids.length - 1"
          @click="save(() => api.reorderMenuGrids(moveDown(gridIds(), gridIndex)))"
          flat
          no-caps
          round
        />
        <q-btn
          class="ff-tap"
          icon="tune"
          :aria-label="`Regras da grade ${grid.name}`"
          @click="openGrid(grid)"
          outline
          no-caps
          :label="$q.screen.lt.sm ? undefined : 'Regras'"
          :round="$q.screen.lt.sm"
        />
        <q-btn
          class="ff-tap"
          icon="add"
          @click="openSize(grid)"
          color="primary"
          unelevated
          no-caps
          :label="$q.screen.lt.sm ? undefined : 'Novo tamanho'"
          :round="$q.screen.lt.sm"
          aria-label="Novo tamanho"
        />
      </template>
      <p v-if="grid.sizes.length === 0" class="sizes__empty">Nenhum tamanho nesta grade ainda.</p>
      <FfTable v-else class="cfg-table" :columns="columns" :label="`Tamanhos de ${grid.name}`">
        <tr
          v-for="(size, index) in grid.sizes"
          :key="size.id"
          :class="{ 'ff-table__click': canManage }"
          @click="canManage ? openSize(grid, size) : undefined"
        >
          <td data-label="Nome">{{ size.name }}</td>
          <td data-label="Diâmetro (cm)" class="ff-table__num">{{ size.diameterCm ?? '—' }}</td>
          <td data-label="Fatias" class="ff-table__num">{{ size.slices ?? '—' }}</td>
          <td data-label="Máx. de partes" class="ff-table__num">{{ size.maxParts }}</td>
          <td class="ff-table__ctl" @click.stop @keydown.stop>
            <q-toggle
              :model-value="size.active"
              color="primary"
              :aria-label="`${size.name}: ativo`"
              :disable="saving || !canManage"
              @update:model-value="(active: boolean) => setActive(size, active)"
            />
          </td>
          <td v-if="canManage" class="ff-table__actions" @click.stop @keydown.stop>
            <q-btn
              icon="edit"
              :aria-label="`Editar ${size.name}`"
              @click="openSize(grid, size)"
              flat
              no-caps
              round
            />
            <q-btn
              icon="arrow_upward"
              :aria-label="`Subir ${size.name}`"
              :disable="saving || index === 0"
              @click="moveSize(grid, moveUp(sizeIds(grid), index))"
              flat
              no-caps
              round
            />
            <q-btn
              icon="arrow_downward"
              :aria-label="`Descer ${size.name}`"
              :disable="saving || index === grid.sizes.length - 1"
              @click="moveSize(grid, moveDown(sizeIds(grid), index))"
              flat
              no-caps
              round
            />
          </td>
        </tr>
      </FfTable>
    </FfCard>
  </template>

  <q-dialog v-model="sizeOpen">
    <q-card class="dialog-card">
      <q-card-section>
        <h2 class="dialog-card__title">{{ editingSize ? 'Editar tamanho' : 'Novo tamanho' }}</h2>
      </q-card-section>
      <q-card-section class="dialog-card__body">
        <FfNotice v-if="notice" tone="attention">{{ notice }}</FfNotice>
        <FfNotice v-if="error" tone="error">{{ error }}</FfNotice>
        <FfNotice v-if="!editingSize">
          O tamanho nasce inativo. Ative depois de preencher os preços.
        </FfNotice>
        <form id="size-form" class="dialog-card__body" @submit.prevent="submitSize">
          <q-input
            v-model="sizeForm.name"
            outlined
            stack-label
            label="Nome"
            :error="!!sizeErrors.name"
            :error-message="sizeErrors.name ?? undefined"
            hide-bottom-space
          />
          <q-input
            v-model="sizeForm.diameterCm"
            inputmode="numeric"
            outlined
            stack-label
            label="Diâmetro em cm (opcional)"
            :error="!!sizeErrors.diameterCm"
            :error-message="sizeErrors.diameterCm ?? undefined"
            hide-bottom-space
          />
          <q-input
            v-model="sizeForm.slices"
            inputmode="numeric"
            outlined
            stack-label
            label="Fatias (opcional)"
            :error="!!sizeErrors.slices"
            :error-message="sizeErrors.slices ?? undefined"
            hide-bottom-space
          />
          <q-select
            v-model="sizeForm.maxParts"
            :options="MAX_PARTS_OPTIONS"
            outlined
            stack-label
            :label="`Máximo de ${sizeGrid?.partLabelPlural ?? 'partes'}`"
            :hint="maxPartsHelp(sizeForm.maxParts, sizeGrid?.partLabelPlural ?? 'partes')"
          />
        </form>
      </q-card-section>
      <q-card-actions align="right" class="dialog-card__actions">
        <q-btn v-close-popup label="Cancelar" outline no-caps />
        <q-btn
          type="submit"
          form="size-form"
          label="Salvar"
          :loading="saving"
          color="primary"
          unelevated
          no-caps
        />
      </q-card-actions>
    </q-card>
  </q-dialog>

  <q-dialog v-model="gridOpen">
    <q-card class="dialog-card">
      <q-card-section>
        <h2 class="dialog-card__title">{{ editingGrid ? 'Regras da grade' : 'Nova grade' }}</h2>
      </q-card-section>
      <q-card-section class="dialog-card__body">
        <FfNotice v-if="notice" tone="attention">{{ notice }}</FfNotice>
        <FfNotice v-if="error" tone="error">{{ error }}</FfNotice>
        <form id="grid-form" class="dialog-card__body" @submit.prevent="submitGrid">
          <q-input
            v-model="gridForm.name"
            outlined
            stack-label
            label="Nome"
            :error="!!gridErrors.name"
            :error-message="gridErrors.name ?? undefined"
            hide-bottom-space
          />
          <div class="dialog-card__pair">
            <q-input
              v-model="gridForm.partLabel"
              outlined
              stack-label
              label="Nome da parte"
              hint="No singular, como sabor"
              :error="!!gridErrors.partLabel"
              :error-message="gridErrors.partLabel ?? undefined"
            />
            <q-input
              v-model="gridForm.partLabelPlural"
              outlined
              stack-label
              label="No plural"
              hint="Como sabores"
              :error="!!gridErrors.partLabelPlural"
              :error-message="gridErrors.partLabelPlural ?? undefined"
            />
          </div>
          <FfOptionCards
            v-model="gridForm.pricingRule"
            :options="PRICING_RULES"
            label="Preço com mais de uma parte"
            show-label
          />
          <FfOptionCards
            v-model="gridForm.fractionOptionPricing"
            :options="FRACTION_PRICING"
            label="Adicional em parte"
            show-label
          />
          <q-item tag="label" class="q-px-none">
            <q-item-section>
              <q-item-label class="text-weight-bold">Misturar categorias</q-item-label>
              <q-item-label caption
                >Permite partes de categorias diferentes na mesma pizza, como salgada e
                doce</q-item-label
              >
            </q-item-section>
            <q-item-section side>
              <q-toggle
                v-model="gridForm.allowMixedCategories"
                color="primary"
                aria-label="Misturar categorias"
              />
            </q-item-section>
          </q-item>
        </form>
      </q-card-section>
      <q-card-actions align="right" class="dialog-card__actions">
        <q-btn v-close-popup label="Cancelar" outline no-caps />
        <q-btn
          type="submit"
          form="grid-form"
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
.sizes__top {
  display: flex;
  gap: 16px;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 16px;
}

.sizes__intro {
  margin: 0;
  color: var(--ff-text-3);
}

.sizes__empty {
  padding: 0 28px;
  margin: 0;
  color: var(--ff-text-3);
}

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

.dialog-card__pair {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
}

.dialog-card__actions {
  gap: 8px;
  padding: 8px 16px 20px;
}
</style>
