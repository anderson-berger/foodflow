<script setup lang="ts">
// O formulário do produto, numa página só (spec 013, seção 8; decisão 161: coluna estreita).
// Moldes: modules/pizza-catalog/tabs/FlavorsTab.vue (dados, cor e foto), modules/product-catalog/
// components/ProductDialog.vue (variações com setas) e modules/menu/tabs/CategoriesTab.vue
// (adicionais com a C4). Copiados, não importados.
import type { MenuProduct } from '@foodflow/contracts';
import { computed, onMounted, reactive, ref, shallowRef } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { api } from '../../../boot/api';
import LeaveDialog from '../../../components/LeaveDialog.vue';
import PageHeader from '../../../components/PageHeader.vue';
import PageShell from '../../../components/PageShell.vue';
import FfButton from '../../../components/ui/FfButton.vue';
import FfCard from '../../../components/ui/FfCard.vue';
import FfField from '../../../components/ui/FfField.vue';
import FfNotice from '../../../components/ui/FfNotice.vue';
import FfOptionCards from '../../../components/ui/FfOptionCards.vue';
import FfSaveBar from '../../../components/ui/FfSaveBar.vue';
import FfSwitchRow from '../../../components/ui/FfSwitchRow.vue';
import { useLeaveGuard } from '../../../composables/useLeaveGuard';
import ImageSlot from '../../../images/ImageSlot.vue';
import { photoLock } from '../../../images/photo-lock';
import NewCategoryDialog from '../components/NewCategoryDialog.vue';
import { formatReais } from '../money';
import { moveDown, moveUp } from '../reorder';
import {
  MAX_VARIANTS,
  PICKER_START,
  allowedCategories,
  changeCategory,
  cloneForm,
  defaultCategoryId,
  emptyForm,
  findIngredient,
  gridOfCategory,
  groupsForProductCategory,
  inheritedGroups,
  isDirty,
  productChanges,
  productFormErrors,
  sameIds,
  showsColor,
  suggestDescription,
  toCreateProduct,
  toProductForm,
  variantPlan,
  DEFAULT_VARIANT_NAME,
  type PriceMode,
  type ProductFormValues,
} from '../product-form';
import { normalizeSearch } from '../product-list';
import { useMenuConfig } from '../useMenuConfig';

const state = useMenuConfig();
const { menu, loading, saving, error, notice, canManage, load, save } = state;
const route = useRoute();
const router = useRouter();

const productId = typeof route.params.id === 'string' ? route.params.id : null;
/** O produto como está gravado; null: produto novo. */
const original = shallowRef<MenuProduct | null>(null);
const missing = ref(false);
const form = reactive<ProductFormValues>(emptyForm());
const saved = shallowRef<ProductFormValues>(cloneForm(form));
const submitted = ref(false);
const done = ref<string | null>(null);

const dirty = computed(() => isDirty(form, saved.value));
const { leaveOpen, answer } = useLeaveGuard(dirty);
const readonly = computed(() => !canManage.value);

const grid = computed(() => (menu.value ? gridOfCategory(menu.value, form.categoryId) : null));
const errors = computed<Record<string, string>>(() =>
  submitted.value && menu.value ? productFormErrors(form, menu.value) : {},
);

function fill(product: MenuProduct | null) {
  const current = menu.value!;
  original.value = product;
  Object.assign(
    form,
    toProductForm(
      current,
      product ?? undefined,
      defaultCategoryId(current, route.query.categoria as string | undefined),
    ),
  );
  saved.value = cloneForm(form);
  submitted.value = false;
}

const find = (id: string) => menu.value?.products.find((product) => product.id === id) ?? null;

onMounted(async () => {
  // Quem veio de um produto recém-criado traz o aviso (ou o erro do meio da gravação).
  const nav = window.history.state as { notice?: string; error?: string } | null;
  await load();
  if (!menu.value) return;
  if (productId) {
    const product = find(productId);
    if (!product) {
      missing.value = true;
      return;
    }
    fill(product);
  } else {
    fill(null);
  }
  if (nav?.notice) done.value = nav.notice;
  if (nav?.error) error.value = nav.error;
});

// Dados

const categoryOptions = computed(() =>
  menu.value
    ? allowedCategories(menu.value, original.value).map((category) => ({
        value: category.id,
        label: category.active ? category.name : `${category.name} (inativa)`,
      }))
    : [],
);

/** Os grupos que a categoria nova não aceita saem da seleção. */
function dropGroupsNotAllowed() {
  const keep = new Set(groupsForProductCategory(menu.value!, form.categoryId).map((g) => g.id));
  form.optionGroupIds = form.optionGroupIds.filter((id) => keep.has(id));
}

function pickCategory(categoryId: string) {
  Object.assign(form, changeCategory(menu.value!, cloneForm(form), categoryId));
  dropGroupsNotAllowed();
}

const newCategoryOpen = ref(false);
function onCategoryCreated(categoryId: string) {
  // Um produto que já existe só troca para categoria da mesma grade.
  if (categoryOptions.value.some((option) => option.value === categoryId)) {
    pickCategory(categoryId);
  } else {
    done.value = 'Categoria criada. Este produto só troca para categorias da mesma grade.';
  }
}

const colorShown = computed(() => showsColor(grid.value));

// Ingredientes

const ingredientName = (id: string) =>
  menu.value?.ingredients.find((ingredient) => ingredient.id === id)?.name ?? id;
const ingredientOptions = ref<string[]>([]);
function filterIngredients(text: string, update: (callback: () => void) => void) {
  update(() => {
    const needle = normalizeSearch(text);
    ingredientOptions.value = (menu.value?.ingredients ?? [])
      .filter((ingredient) => normalizeSearch(ingredient.name).includes(needle))
      .map((ingredient) => ingredient.id);
  });
}

const addIngredientId = (id: string) => {
  if (!form.ingredientIds.includes(id)) form.ingredientIds = [...form.ingredientIds, id];
};

/** Enter com um nome novo cria o ingrediente e já o seleciona; nome repetido seleciona o que existe. */
async function addIngredient(text: string, accept: () => void) {
  // Quem inclui na seleção é esta função, não o select.
  accept();
  const name = text.trim();
  if (name === '' || !menu.value) return;
  const existing = findIngredient(menu.value.ingredients, name);
  if (existing) return addIngredientId(existing.id);
  if (name.length > 40) {
    error.value = 'O nome do ingrediente tem até 40 letras.';
    return;
  }
  let createdId = '';
  const ok = await save(async () => {
    createdId = (await api.createMenuIngredient({ name })).id;
  });
  if (ok) addIngredientId(createdId);
}

const suggestOpen = ref(false);
function suggest() {
  if (form.description.trim() === '') return applySuggestion();
  suggestOpen.value = true;
}
function applySuggestion() {
  form.description = suggestDescription(form.ingredientIds.map(ingredientName));
  suggestOpen.value = false;
}

// Foto

const lock = computed(() =>
  photoLock({ creating: original.value === null, dirty: dirty.value, noun: 'produto' }),
);
const currentPhoto = computed(() => (productId ? (find(productId)?.photoUrl ?? null) : null));

/** Grava a foto e traz o produto gravado de volta ao formulário (version novo). */
async function savePhoto(call: () => Promise<unknown>): Promise<boolean> {
  const ok = await save(call);
  const fresh = productId ? find(productId) : null;
  if (ok && fresh) fill(fresh);
  return ok;
}

// Preço

const tierOptions = computed(() =>
  (menu.value?.tiers ?? [])
    .filter((tier) => tier.gridId === grid.value?.id)
    .map((tier) => {
      const prices = (grid.value?.sizes ?? [])
        .filter((size) => size.active)
        .flatMap((size) => {
          const price = tier.prices.find((entry) => entry.sizeId === size.id);
          return price ? [`${size.name} R$ ${formatReais(price.priceCents)}`] : [];
        });
      return {
        value: tier.id,
        label: prices.length ? `${tier.name} · ${prices.join(' · ')}` : tier.name,
      };
    }),
);
const PRICE_MODES = [
  {
    value: 'tier',
    title: 'Faixa',
    description: 'Um preço por tamanho, igual ao de outros produtos',
  },
  { value: 'own', title: 'Preço próprio', description: 'Você digita o preço de cada tamanho' },
];

const addVariant = () => form.variants.push({ id: null, name: '', price: '', active: true });
const removeVariant = (index: number) => form.variants.splice(index, 1);
const moveVariant = (index: number, up: boolean) => {
  form.variants = up ? moveUp(form.variants, index) : moveDown(form.variants, index);
};

// Adicionais

const inherited = computed(() => (menu.value ? inheritedGroups(menu.value, form.categoryId) : []));
const groupOptions = computed(() =>
  menu.value
    ? groupsForProductCategory(menu.value, form.categoryId).map((group) => ({
        value: group.id,
        label: group.active ? group.name : `${group.name} (inativo)`,
      }))
    : [],
);
const groupLabel = (id: string) => groupOptions.value.find((o) => o.value === id)?.label ?? id;

// Gravação

/** Falha no meio: o que já foi gravado fica; recarrega o produto e mostra o erro. */
async function reloadAfterFailure() {
  const message = error.value;
  const kept = notice.value;
  await load();
  if (!error.value) error.value = message;
  if (!notice.value) notice.value = kept;
  const fresh = productId ? find(productId) : null;
  if (fresh) fill(fresh);
}

async function create() {
  const m = menu.value!;
  const box: { product: MenuProduct | null } = { product: null };
  const ok = await save(async () => {
    box.product = await api.createMenuProduct(toCreateProduct(form, m));
    if (form.optionGroupIds.length > 0) {
      await api.setMenuProductOptionGroups(box.product.id, { groupIds: [...form.optionGroupIds] });
    }
  });
  if (!box.product) return;
  // O produto existe: a tela passa a ser a dele, com o aviso ou o erro.
  saved.value = cloneForm(form);
  await router.replace({
    path: `/cardapio/produtos/${box.product.id}`,
    state: ok
      ? { notice: 'Produto criado. Agora você pode enviar a foto.' }
      : { error: error.value ?? 'Não foi possível gravar tudo.' },
  });
}

async function update(product: MenuProduct) {
  const m = menu.value!;
  const ok = await save(async () => {
    const changes = productChanges(product, form, m);
    if (changes) await api.updateMenuProduct(product.id, changes);
    if (!sameIds(form.ingredientIds, product.ingredientIds)) {
      await api.setMenuProductIngredients(product.id, { ingredientIds: [...form.ingredientIds] });
    }
    if (!sameIds(form.optionGroupIds, product.optionGroupIds)) {
      await api.setMenuProductOptionGroups(product.id, { groupIds: [...form.optionGroupIds] });
    }
    if (!gridOfCategory(m, form.categoryId)) {
      const plan = variantPlan(product, form.variants);
      // As novas primeiro: desativar a última variação ativa só passa com outra no lugar.
      const createdIds: string[] = [];
      for (const input of plan.creates) {
        createdIds.push((await api.createMenuVariant(product.id, input)).id);
      }
      for (const update of plan.updates) await api.updateMenuVariant(update.id, update.input);
      if (plan.reorder) {
        const next = [...createdIds];
        await api.reorderMenuVariants(
          product.id,
          form.variants.map((row) => row.id ?? next.shift()!),
        );
      }
    }
  });
  if (ok) {
    const fresh = find(product.id);
    if (fresh) fill(fresh);
    done.value = 'Alterações salvas.';
    return;
  }
  await reloadAfterFailure();
}

async function submit() {
  if (!menu.value || saving.value) return;
  submitted.value = true;
  done.value = null;
  if (Object.keys(productFormErrors(form, menu.value)).length > 0) {
    error.value = 'Corrija os campos marcados.';
    return;
  }
  error.value = null;
  notice.value = null;
  if (original.value) await update(original.value);
  else await create();
}

function discard() {
  fill(original.value);
  error.value = null;
  notice.value = null;
}
</script>

<template>
  <PageShell narrow>
    <PageHeader
      eyebrow="Cardápio"
      :title="productId ? (original?.name ?? 'Produto') : 'Novo produto'"
    >
      <template #actions>
        <FfButton
          variant="secondary"
          icon="arrow_back"
          label="Voltar aos produtos"
          collapse
          @click="router.push('/cardapio/produtos')"
        />
      </template>
    </PageHeader>

    <FfNotice v-if="done" tone="info">{{ done }}</FfNotice>
    <FfNotice v-if="notice" tone="attention">{{ notice }}</FfNotice>
    <FfNotice v-if="error" tone="error">
      {{ error }}
      <template v-if="!menu" #action
        ><FfButton variant="text" label="Recarregar" @click="load"
      /></template>
    </FfNotice>
    <q-spinner v-if="loading && !menu" size="2em" aria-label="Carregando" />
    <FfNotice v-if="missing" tone="error">Produto não encontrado.</FfNotice>

    <form v-if="menu && !missing" class="pf" novalidate @submit.prevent="submit">
      <FfCard title="Dados">
        <div class="pf__fields">
          <FfField v-model="form.name" label="Nome" :error="errors.name" :disable="readonly" />
          <FfField label="Categoria" :error="errors.categoryId">
            <template #default="{ id }">
              <div class="pf__row">
                <q-select
                  :for="id"
                  class="pf__grow"
                  :model-value="form.categoryId"
                  :options="categoryOptions"
                  emit-value
                  map-options
                  outlined
                  hide-bottom-space
                  :disable="readonly"
                  :error="errors.categoryId !== undefined"
                  @update:model-value="pickCategory"
                />
                <FfButton
                  v-if="canManage"
                  variant="secondary"
                  icon="add"
                  label="Nova categoria"
                  @click="newCategoryOpen = true"
                />
              </div>
            </template>
          </FfField>
          <FfField
            label="Descrição"
            help="Até 300 letras. Aparece na loja."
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
                :disable="readonly"
                :error="errors.description !== undefined"
                hide-bottom-space
              />
              <div v-if="canManage">
                <FfButton
                  variant="text"
                  compact
                  icon="auto_awesome"
                  label="Sugerir pelos ingredientes"
                  :disable="form.ingredientIds.length === 0"
                  @click="suggest"
                />
              </div>
            </template>
          </FfField>
          <FfSwitchRow
            v-model="form.featured"
            title="Destaque"
            help="Aparece primeiro na categoria."
            :disable="readonly"
          />
          <div v-if="colorShown" class="pf__color">
            <span class="pf__color-label">Cor</span>
            <template v-if="form.color !== null">
              <input
                v-model="form.color"
                type="color"
                aria-label="Cor do produto"
                :disabled="readonly"
              />
              <FfButton
                v-if="canManage"
                variant="text"
                compact
                label="Sem cor"
                @click="form.color = null"
              />
            </template>
            <FfButton
              v-else-if="canManage"
              variant="text"
              compact
              label="Escolher cor"
              @click="form.color = PICKER_START"
            />
            <span v-else class="pf__muted">Sem cor</span>
            <span class="pf__muted">Usada no desenho da divisão da pizza.</span>
            <span v-if="errors.color" class="pf__error">{{ errors.color }}</span>
          </div>
        </div>
      </FfCard>

      <FfCard
        title="Ingredientes"
        description="Escolha na lista ou digite um nome novo e aperte Enter para criar."
      >
        <FfField label="Ingredientes">
          <template #default="{ id }">
            <q-select
              :for="id"
              :model-value="form.ingredientIds"
              :options="ingredientOptions"
              :option-label="ingredientName"
              multiple
              use-chips
              use-input
              emit-value
              outlined
              hide-bottom-space
              input-debounce="0"
              hide-dropdown-icon
              :disable="readonly"
              @update:model-value="(ids: string[]) => (form.ingredientIds = ids)"
              @filter="filterIngredients"
              @new-value="addIngredient"
            >
              <template #no-option>
                <q-item
                  ><q-item-section class="text-grey"
                    >Nenhum ingrediente. Aperte Enter para criar.</q-item-section
                  ></q-item
                >
              </template>
            </q-select>
          </template>
        </FfField>
      </FfCard>

      <FfCard class="pf__photo">
        <ImageSlot
          v-if="original"
          kind="photo"
          label="Foto"
          empty-label="Sem foto"
          :url="currentPhoto"
          :can-manage="canManage && lock === null"
          :busy="saving || lock !== null"
          :confirm="(key) => savePhoto(() => api.putMenuProductPhoto(original!.id, { key }))"
          :remove="() => savePhoto(() => api.deleteMenuProductPhoto(original!.id))"
        />
        <h2 v-else>Foto</h2>
        <p v-if="lock" class="pf__muted">{{ lock }}</p>
      </FfCard>

      <FfCard title="Preço">
        <p v-if="form.categoryId === ''" class="pf__muted">
          Escolha a categoria para definir o preço.
        </p>

        <div v-else-if="grid" class="pf__fields">
          <FfOptionCards
            :model-value="form.priceMode"
            label="Como o preço é definido"
            :options="PRICE_MODES"
            :disable="readonly"
            @update:model-value="(mode: string) => (form.priceMode = mode as PriceMode)"
          />
          <FfField v-if="form.priceMode === 'tier'" label="Faixa" :error="errors.tierId">
            <template #default="{ id }">
              <q-select
                v-model="form.tierId"
                :for="id"
                :options="tierOptions"
                emit-value
                map-options
                outlined
                hide-bottom-space
                :disable="readonly"
                :error="errors.tierId !== undefined"
              />
              <p v-if="tierOptions.length === 0" class="pf__muted">
                Esta grade ainda não tem faixas. Crie uma em
                <router-link to="/cardapio/configuracao?aba=faixas"
                  >Configuração › Faixas</router-link
                >
                ou escolha "Preço próprio".
              </p>
            </template>
          </FfField>
          <div v-else class="pf__sizes">
            <FfField
              v-for="size in grid.sizes"
              :key="size.id"
              :model-value="form.cells[size.id] ?? ''"
              @update:model-value="(text) => (form.cells[size.id] = String(text ?? ''))"
              :label="size.active ? size.name : `${size.name} (inativo)`"
              prefix="R$"
              inputmode="decimal"
              :class="{ 'pf__size--off': !size.active }"
              :error="errors[`cell:${size.id}`]"
              :disable="readonly"
            />
          </div>
        </div>

        <div v-else class="pf__fields">
          <p v-if="errors.variants" class="pf__error" role="alert">{{ errors.variants }}</p>
          <ol class="pf__variants" aria-label="Variações">
            <li
              v-for="(row, index) in form.variants"
              :key="row.id ?? `new-${index}`"
              class="pf__variant"
            >
              <FfField
                v-model="row.name"
                class="pf__variant-name"
                label="Rótulo"
                :error="errors[`variant:${index}:name`]"
                :disable="readonly"
              />
              <FfField
                v-model="row.price"
                class="pf__variant-price"
                label="Preço"
                prefix="R$"
                inputmode="decimal"
                :error="errors[`variant:${index}:price`]"
                :disable="readonly"
              />
              <div v-if="canManage" class="pf__variant-ctl">
                <q-toggle
                  v-model="row.active"
                  color="primary"
                  label="Ativa"
                  :aria-label="`${row.name || 'Variação'}: ativa`"
                />
                <FfButton
                  variant="text"
                  icon="arrow_upward"
                  icon-only
                  :aria-label="`Subir ${row.name || 'variação'}`"
                  :disable="index === 0"
                  @click="moveVariant(index, true)"
                />
                <FfButton
                  variant="text"
                  icon="arrow_downward"
                  icon-only
                  :aria-label="`Descer ${row.name || 'variação'}`"
                  :disable="index === form.variants.length - 1"
                  @click="moveVariant(index, false)"
                />
                <FfButton
                  v-if="row.id === null && form.variants.length > 1"
                  variant="text"
                  icon="close"
                  icon-only
                  :aria-label="`Remover ${row.name || 'variação'}`"
                  @click="removeVariant(index)"
                />
              </div>
            </li>
          </ol>
          <div v-if="canManage">
            <FfButton
              variant="secondary"
              icon="add"
              label="Adicionar variação"
              :disable="form.variants.length >= MAX_VARIANTS"
              @click="addVariant"
            />
          </div>
          <p class="pf__muted">
            Com uma variação ativa só, a loja não mostra o rótulo ("{{ DEFAULT_VARIANT_NAME }}").
            Para tirar uma variação do cardápio, desative-a.
          </p>
        </div>
      </FfCard>

      <FfCard title="Adicionais">
        <div v-if="inherited.length > 0" class="pf__fields">
          <p class="pf__subtitle">Da categoria</p>
          <ul class="pf__inherited">
            <li v-for="group in inherited" :key="group.id">{{ group.name }}</li>
          </ul>
          <p class="pf__muted">
            Valem para todos os produtos da categoria. Mude em
            <router-link to="/cardapio/configuracao?aba=adicionais"
              >Configuração › Adicionais</router-link
            >.
          </p>
        </div>
        <FfField
          label="Só deste produto"
          :help="
            groupOptions.length === 0
              ? 'Nenhum grupo serve para esta categoria. Crie um em Configuração › Adicionais.'
              : 'Os grupos aparecem neste produto, nesta ordem'
          "
        >
          <template #default="{ id }">
            <q-select
              v-model="form.optionGroupIds"
              :for="id"
              :options="groupOptions"
              multiple
              use-chips
              emit-value
              map-options
              outlined
              hide-bottom-space
              :disable="readonly || groupOptions.length === 0"
            />
          </template>
        </FfField>
        <ol
          v-if="form.optionGroupIds.length > 0"
          class="pf__links"
          aria-label="Ordem dos adicionais"
        >
          <li v-for="(groupId, index) in form.optionGroupIds" :key="groupId" class="pf__link">
            <span class="pf__link-name">{{ groupLabel(groupId) }}</span>
            <template v-if="canManage">
              <FfButton
                variant="text"
                icon="arrow_upward"
                icon-only
                :aria-label="`Subir ${groupLabel(groupId)}`"
                :disable="index === 0"
                @click="form.optionGroupIds = moveUp(form.optionGroupIds, index)"
              />
              <FfButton
                variant="text"
                icon="arrow_downward"
                icon-only
                :aria-label="`Descer ${groupLabel(groupId)}`"
                :disable="index === form.optionGroupIds.length - 1"
                @click="form.optionGroupIds = moveDown(form.optionGroupIds, index)"
              />
            </template>
          </li>
        </ol>
      </FfCard>

      <FfSaveBar
        v-if="canManage"
        :dirty="dirty"
        :saving="saving"
        :save-label="original ? 'Salvar alterações' : 'Criar produto'"
        @save="submit"
        @discard="discard"
      />
    </form>

    <NewCategoryDialog v-model="newCategoryOpen" :state="state" @created="onCategoryCreated" />
    <LeaveDialog v-model="leaveOpen" @answer="answer" />

    <q-dialog v-model="suggestOpen">
      <q-card class="pf__dialog">
        <q-card-section>
          <h2 class="pf__dialog-title">Trocar a descrição?</h2>
          <p class="pf__muted">A descrição atual será substituída pelos ingredientes.</p>
        </q-card-section>
        <q-card-actions align="right">
          <FfButton v-close-popup variant="secondary" label="Manter a atual" />
          <FfButton label="Trocar" @click="applySuggestion" />
        </q-card-actions>
      </q-card>
    </q-dialog>
  </PageShell>
</template>

<style scoped>
.pf a {
  color: var(--ff-primary);
}

.pf__fields {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.pf__row {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: flex-start;
}

.pf__grow {
  flex: 1 1 220px;
  min-width: 0;
}

.pf__photo :deep(h2) {
  margin: 0 0 12px;
  font-size: 20px;
  font-weight: 700;
  line-height: 1.25;
}

.pf__muted {
  margin: 0;
  font-size: 13px;
  color: var(--ff-text-3);
}

.pf__subtitle {
  margin: 0;
  font-size: 14px;
  font-weight: 600;
}

.pf__error {
  margin: 0;
  font-size: 13px;
  color: var(--ff-error);
}

.pf__color {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 12px;
  align-items: center;
}

.pf__color-label {
  font-size: 13px;
  font-weight: 600;
  color: var(--ff-text-secondary);
}

.pf__sizes {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
  gap: 16px;
}

.pf__size--off {
  opacity: 0.6;
}

.pf__variants,
.pf__links,
.pf__inherited {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 0;
  margin: 0;
  list-style: none;
}

.pf__inherited {
  gap: 4px;
  font-size: 14px;
}

.pf__variant {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: flex-end;
}

.pf__variant-name {
  flex: 2 1 180px;
}

.pf__variant-price {
  flex: 1 1 130px;
}

.pf__variant-ctl {
  display: flex;
  align-items: center;
}

.pf__link {
  display: flex;
  gap: 4px;
  align-items: center;
}

.pf__link-name {
  flex: 1;
  min-width: 0;
  font-size: 14px;
}

.pf__dialog {
  width: min(440px, 92vw);
  border-radius: var(--ff-radius-card);
}

.pf__dialog-title {
  margin: 0 0 8px;
  font-size: 20px;
  font-weight: 700;
}
</style>
