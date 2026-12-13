<script setup lang="ts">
// Molde: modules/pizza-catalog/tabs/TiersTab.vue (preços por tamanho), agora em cartão por grade
// e com diálogo, porque a faixa tem um preço por tamanho da grade, inativos inclusive.
import type { MenuGrid, MenuTier } from '@foodflow/contracts';
import { computed, reactive, ref, shallowRef } from 'vue';
import { RouterLink } from 'vue-router';
import { api } from '../../../boot/api';
import EmptyState from '../../../components/EmptyState.vue';
import FfCard from '../../../components/ui/FfCard.vue';
import FfNotice from '../../../components/ui/FfNotice.vue';
import FfTable, { type FfTableColumn } from '../../../components/ui/FfTable.vue';
import { formatReais } from '../money';
import { moveDown, moveUp } from '../reorder';
import { tierChanges, tierFormErrors, tierPrices, toTierForm } from '../tier-form';
import type { MenuConfigState } from '../useMenuConfig';

const props = defineProps<{ state: MenuConfigState }>();
const { menu, saving, error, notice, canManage, save } = props.state;

const grids = computed(() => menu.value?.grids ?? []);
const tiersOf = (grid: MenuGrid) => (menu.value?.tiers ?? []).filter((t) => t.gridId === grid.id);

function columnsOf(grid: MenuGrid): FfTableColumn[] {
  return [
    { key: 'name', label: 'Faixa' },
    ...grid.sizes.map((size) => ({ key: size.id, label: size.name, num: true })),
    ...(canManage.value ? [{ key: 'actions', label: 'Ações', srOnly: true }] : []),
  ];
}

const priceText = (tier: MenuTier, sizeId: string) => {
  const price = tier.prices.find((stored) => stored.sizeId === sizeId);
  return price ? formatReais(price.priceCents) : '—';
};

const open = ref(false);
/** A faixa em edição; null: criando em `dialogGrid`. */
const editing = shallowRef<MenuTier | null>(null);
const dialogGrid = shallowRef<MenuGrid | null>(null);
const form = reactive(toTierForm([]));
const submitted = ref(false);
const sizes = computed(() => dialogGrid.value?.sizes ?? []);
const errors = computed(() => (submitted.value ? tierFormErrors(form, sizes.value) : {}));

function fill(grid: MenuGrid, tier?: MenuTier) {
  dialogGrid.value = grid;
  editing.value = tier ?? null;
  submitted.value = false;
  const next = toTierForm(grid.sizes, tier);
  form.name = next.name;
  form.cells = next.cells;
}

function openDialog(grid: MenuGrid, tier?: MenuTier) {
  // Um aviso de uma ação anterior não é deste diálogo.
  error.value = null;
  notice.value = null;
  fill(grid, tier);
  open.value = true;
}

const ids = (grid: MenuGrid) => tiersOf(grid).map((tier) => tier.id);
const move = (grid: MenuGrid, list: string[]) => save(() => api.reorderMenuTiers(grid.id, list));

async function submit() {
  submitted.value = true;
  const grid = dialogGrid.value;
  if (!grid || Object.keys(tierFormErrors(form, grid.sizes)).length > 0) return;
  const original = editing.value;
  if (!original) {
    const input = { gridId: grid.id, name: form.name.trim(), prices: tierPrices(form, grid.sizes) };
    if (await save(() => api.createMenuTier(input))) open.value = false;
    return;
  }
  const changes = tierChanges(original, form, grid.sizes);
  if (!changes || (await save(() => api.updateMenuTier(original.id, changes)))) {
    open.value = false;
    return;
  }
  // Depois de um conflito, o formulário passa a mostrar o que está gravado.
  const current = menu.value?.tiers.find((tier) => tier.id === original.id);
  const freshGrid = menu.value?.grids.find((g) => g.id === grid.id);
  if (current && freshGrid && current.version !== original.version) fill(freshGrid, current);
}
</script>

<template>
  <EmptyState
    v-if="grids.length === 0"
    icon="payments"
    title="Crie uma grade de tamanhos antes"
    text="As faixas dão um preço por tamanho da grade."
  >
    <RouterLink :to="{ query: { aba: 'tamanhos' } }">Ir para Tamanhos</RouterLink>
  </EmptyState>
  <template v-else>
    <p class="tiers__intro">
      A faixa é opcional: um produto pode entrar numa faixa ou ter preço próprio, tamanho a tamanho.
    </p>
    <FfCard
      v-for="grid in grids"
      :key="grid.id"
      flush
      :title="grid.name"
      description="A ordem aqui é a ordem das faixas no produto."
    >
      <template v-if="canManage && grid.sizes.length > 0" #actions>
        <q-btn
          class="ff-tap"
          icon="add"
          @click="openDialog(grid)"
          color="primary"
          unelevated
          no-caps
          :label="$q.screen.lt.sm ? undefined : 'Nova faixa'"
          :round="$q.screen.lt.sm"
          aria-label="Nova faixa"
        />
      </template>
      <p v-if="grid.sizes.length === 0" class="tiers__empty">
        Crie os tamanhos antes das faixas.
        <RouterLink :to="{ query: { aba: 'tamanhos' } }">Ir para Tamanhos</RouterLink>
      </p>
      <p v-else-if="tiersOf(grid).length === 0" class="tiers__empty">
        Nenhuma faixa nesta grade ainda.
      </p>
      <FfTable
        v-else
        class="cfg-table"
        :columns="columnsOf(grid)"
        :label="`Faixas de ${grid.name}`"
      >
        <tr
          v-for="(tier, index) in tiersOf(grid)"
          :key="tier.id"
          :class="{ 'ff-table__click': canManage }"
          @click="canManage ? openDialog(grid, tier) : undefined"
        >
          <td data-label="Faixa">{{ tier.name }}</td>
          <td
            v-for="size in grid.sizes"
            :key="size.id"
            :data-label="size.active ? size.name : `${size.name} (inativo)`"
            class="ff-table__num"
            :class="{ tiers__off: !size.active }"
          >
            {{ priceText(tier, size.id) }}
          </td>
          <td v-if="canManage" class="ff-table__actions" @click.stop @keydown.stop>
            <q-btn
              icon="edit"
              :aria-label="`Editar ${tier.name}`"
              @click="openDialog(grid, tier)"
              flat
              no-caps
              round
            />
            <q-btn
              icon="arrow_upward"
              :aria-label="`Subir ${tier.name}`"
              :disable="saving || index === 0"
              @click="move(grid, moveUp(ids(grid), index))"
              flat
              no-caps
              round
            />
            <q-btn
              icon="arrow_downward"
              :aria-label="`Descer ${tier.name}`"
              :disable="saving || index === tiersOf(grid).length - 1"
              @click="move(grid, moveDown(ids(grid), index))"
              flat
              no-caps
              round
            />
          </td>
        </tr>
      </FfTable>
    </FfCard>
  </template>

  <q-dialog v-model="open">
    <q-card class="dialog-card">
      <q-card-section>
        <h2 class="dialog-card__title">{{ editing ? 'Editar faixa' : 'Nova faixa' }}</h2>
      </q-card-section>
      <q-card-section class="dialog-card__body">
        <FfNotice v-if="notice" tone="attention">{{ notice }}</FfNotice>
        <FfNotice v-if="error" tone="error">{{ error }}</FfNotice>
        <form id="tier-form" class="dialog-card__body" @submit.prevent="submit">
          <q-input
            v-model="form.name"
            outlined
            stack-label
            label="Nome"
            :error="!!errors.name"
            :error-message="errors.name ?? undefined"
            hide-bottom-space
          />
          <q-input
            v-for="size in sizes"
            :key="size.id"
            :model-value="form.cells[size.id] ?? ''"
            @update:model-value="(text) => (form.cells[size.id] = String(text ?? ''))"
            prefix="R$"
            inputmode="decimal"
            outlined
            stack-label
            :label="size.active ? size.name : `${size.name} (inativo)`"
            :hint="size.active ? '' : 'Pode ficar vazio enquanto o tamanho está inativo'"
            :error="!!errors[size.id]"
            :error-message="errors[size.id] ?? undefined"
          />
        </form>
      </q-card-section>
      <q-card-actions align="right" class="dialog-card__actions">
        <q-btn v-close-popup label="Cancelar" outline no-caps />
        <q-btn
          type="submit"
          form="tier-form"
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
.tiers__intro {
  margin: 0 0 16px;
  color: var(--ff-text-3);
}

.tiers__empty {
  padding: 0 28px;
  margin: 0;
  color: var(--ff-text-3);
}

.tiers__off {
  color: var(--ff-text-3);
  opacity: 0.6;
}

@media (max-width: 599px) {
  .cfg-table :deep(td:first-child) {
    padding-right: 150px;
  }
}

.dialog-card {
  width: min(440px, 92vw);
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
