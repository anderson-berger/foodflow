<script setup lang="ts">
// Molde: modules/product-catalog/tabs/CategoriesTab.vue (lista e diálogo de nome), com busca e exclusão.
import type { MenuIngredient } from '@foodflow/contracts';
import { computed, ref, shallowRef } from 'vue';
import { api } from '../../../boot/api';
import EmptyState from '../../../components/EmptyState.vue';
import FfCard from '../../../components/ui/FfCard.vue';
import FfField from '../../../components/ui/FfField.vue';
import FfListRow from '../../../components/ui/FfListRow.vue';
import FfNotice from '../../../components/ui/FfNotice.vue';
import { deleteIngredientText, productCountText, productsWithIngredient } from '../counts';
import type { MenuConfigState } from '../useMenuConfig';

const props = defineProps<{ state: MenuConfigState }>();
const { menu, saving, error, notice, canManage, save } = props.state;

const ingredients = computed(() => menu.value?.ingredients ?? []);
const products = computed(() => menu.value?.products ?? []);
const search = ref('');
const shown = computed(() => {
  const term = search.value.trim().toLocaleLowerCase('pt-BR');
  return ingredients.value.filter((ingredient) =>
    ingredient.name.toLocaleLowerCase('pt-BR').includes(term),
  );
});
const usage = (ingredient: MenuIngredient) => productsWithIngredient(products.value, ingredient.id);
const usageText = (ingredient: MenuIngredient) =>
  usage(ingredient) === 0 ? 'Sem uso' : `Usado em ${productCountText(usage(ingredient))}`;

// Diálogo do nome
const open = ref(false);
/** null: o diálogo está criando. */
const editing = shallowRef<MenuIngredient | null>(null);
const name = ref('');
const nameError = ref<string | null>(null);

function openDialog(ingredient?: MenuIngredient) {
  // Um aviso de uma ação anterior não é deste diálogo.
  error.value = null;
  notice.value = null;
  editing.value = ingredient ?? null;
  name.value = ingredient?.name ?? '';
  nameError.value = null;
  open.value = true;
}

async function submit() {
  const text = name.value.trim();
  if (text.length < 1 || text.length > 40) {
    nameError.value = 'De 1 a 40 letras';
    return;
  }
  const original = editing.value;
  if (!original) {
    if (await save(() => api.createMenuIngredient({ name: text }))) open.value = false;
    return;
  }
  if (
    text === original.name ||
    (await save(() =>
      api.updateMenuIngredient(original.id, { version: original.version, name: text }),
    ))
  ) {
    open.value = false;
    return;
  }
  // Depois de um conflito, o campo passa a mostrar o que está gravado.
  const current = ingredients.value.find((ingredient) => ingredient.id === original.id);
  if (current && current.version !== original.version) openDialog(current);
}

// Confirmação de excluir
const removeOpen = ref(false);
const removing = shallowRef<MenuIngredient | null>(null);

function askRemove(ingredient: MenuIngredient) {
  error.value = null;
  notice.value = null;
  removing.value = ingredient;
  removeOpen.value = true;
}

async function confirmRemove() {
  const ingredient = removing.value;
  if (ingredient && (await save(() => api.deleteMenuIngredient(ingredient.id)))) {
    removeOpen.value = false;
  }
}
</script>

<template>
  <EmptyState
    v-if="ingredients.length === 0"
    icon="egg_alt"
    title="Nenhum ingrediente cadastrado"
    text="Os ingredientes aparecem na descrição dos produtos, como muçarela e tomate."
  >
    <q-btn
      class="ff-btn"
      v-if="canManage"
      icon="add"
      label="Novo ingrediente"
      @click="openDialog()"
      color="primary"
      unelevated
      no-caps
    />
  </EmptyState>
  <FfCard
    v-else
    flush
    title="Ingredientes"
    description="Ficam disponíveis para escolher em cada produto."
  >
    <template v-if="canManage" #actions>
      <q-btn
        class="ff-btn ff-tap"
        icon="add"
        @click="openDialog()"
        color="primary"
        unelevated
        no-caps
        :label="$q.screen.lt.sm ? undefined : 'Novo ingrediente'"
        :round="$q.screen.lt.sm"
        aria-label="Novo ingrediente"
      />
    </template>
    <div class="ingredients__search">
      <q-input
        v-model="search"
        outlined
        dense
        clearable
        placeholder="Buscar ingrediente"
        aria-label="Buscar ingrediente"
        hide-bottom-space
      >
        <template #prepend><q-icon name="search" /></template>
      </q-input>
    </div>
    <p v-if="shown.length === 0" class="ingredients__empty">Nenhum ingrediente com esse nome.</p>
    <FfListRow
      v-for="ingredient in shown"
      :key="ingredient.id"
      :title="ingredient.name"
      :subtitle="usageText(ingredient)"
      icon="egg_alt"
      @click="canManage ? openDialog(ingredient) : undefined"
    >
      <template v-if="canManage" #actions>
        <q-btn
          class="ff-btn"
          icon="edit"
          :aria-label="`Editar ${ingredient.name}`"
          @click.stop="openDialog(ingredient)"
          flat
          no-caps
          round
        />
        <q-btn
          class="ff-btn"
          icon="delete"
          :aria-label="`Excluir ${ingredient.name}`"
          @click.stop="askRemove(ingredient)"
          flat
          no-caps
          round
        />
      </template>
    </FfListRow>
  </FfCard>

  <q-dialog v-model="open">
    <q-card class="dialog-card">
      <q-card-section>
        <h2 class="dialog-card__title">
          {{ editing ? 'Editar ingrediente' : 'Novo ingrediente' }}
        </h2>
      </q-card-section>
      <q-card-section class="dialog-card__body">
        <FfNotice v-if="notice" tone="attention">{{ notice }}</FfNotice>
        <FfNotice v-if="error" tone="error">{{ error }}</FfNotice>
        <form id="ingredient-form" class="dialog-card__body" @submit.prevent="submit">
          <FfField v-model="name" label="Nome" :error="nameError" />
        </form>
      </q-card-section>
      <q-card-actions align="right" class="dialog-card__actions">
        <q-btn class="ff-btn" v-close-popup label="Cancelar" outline no-caps />
        <q-btn
          class="ff-btn"
          type="submit"
          form="ingredient-form"
          label="Salvar"
          :loading="saving"
          color="primary"
          unelevated
          no-caps
        />
      </q-card-actions>
    </q-card>
  </q-dialog>

  <q-dialog v-model="removeOpen">
    <q-card class="dialog-card">
      <q-card-section>
        <h2 class="dialog-card__title">Excluir ingrediente</h2>
      </q-card-section>
      <q-card-section class="dialog-card__body">
        <FfNotice v-if="error" tone="error">{{ error }}</FfNotice>
        <p v-if="removing" class="dialog-card__text">
          {{ deleteIngredientText(removing.name, usage(removing)) }}
        </p>
      </q-card-section>
      <q-card-actions align="right" class="dialog-card__actions">
        <q-btn class="ff-btn" v-close-popup label="Cancelar" outline no-caps />
        <q-btn
          class="ff-btn"
          label="Excluir"
          :loading="saving"
          @click="confirmRemove"
          color="primary"
          unelevated
          no-caps
        />
      </q-card-actions>
    </q-card>
  </q-dialog>
</template>

<style scoped>
.ingredients__search {
  padding: 0 28px 12px;
}

.ingredients__empty {
  padding: 0 28px;
  margin: 0;
  color: var(--ff-text-3);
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

.dialog-card__text {
  margin: 0;
}

.dialog-card__actions {
  gap: 8px;
  padding: 8px 16px 20px;
}
</style>
