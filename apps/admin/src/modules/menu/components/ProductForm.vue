<script setup lang="ts">
// O formulário do produto (spec 013, seção 8; spec 015). O essencial primeiro (foto, nome,
// categoria e preço), o resto em seções recolhidas (decisão 184), a prévia da loja à direita
// no desktop (decisão 185) e a foto escolhida ao criar (decisão 186).
// Com `productId` edita (página); sem ele cria (modal, com rascunho: spec 017, decisão 192).
import type { MenuProduct } from '@foodflow/contracts';
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  reactive,
  ref,
  shallowRef,
  watch,
} from 'vue';
import { useRouter } from 'vue-router';
import { api } from '../../../boot/api';
import FfCard from '../../../components/ui/FfCard.vue';
import FfField from '../../../components/ui/FfField.vue';
import FfNotice from '../../../components/ui/FfNotice.vue';
import FfSaveBar from '../../../components/ui/FfSaveBar.vue';
import FfSwitchRow from '../../../components/ui/FfSwitchRow.vue';
import { photoLock } from '../../../images/photo-lock';
import { uploadImage } from '../../../images/upload';
import { useSessionStore } from '../../../stores/session';
import NewCategoryDialog from '../components/NewCategoryDialog.vue';
import ProductPhoto from '../components/ProductPhoto.vue';
import ProductSection from '../components/ProductSection.vue';
import ProductStorePreview from '../components/ProductStorePreview.vue';
import { formatReais } from '../money';
import { moveDown, moveUp } from '../reorder';
import {
  MAX_VARIANTS,
  NEW_CATEGORY,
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
  isSinglePrice,
  nextProductForm,
  previewPrice,
  productChanges,
  productFormErrors,
  sameIds,
  sectionSummaries,
  sectionsWithErrors,
  tierPriceLine,
  toCreateProduct,
  toProductForm,
  variantPlan,
  DEFAULT_VARIANT_NAME,
  type PriceMode,
  type ProductFormValues,
  type ProductSectionId,
} from '../product-form';
import { clearDraft, draftKey, readDraft, restoreDraft, writeDraft } from '../product-draft';
import { normalizeSearch } from '../product-list';
import type { MenuConfigState } from '../useMenuConfig';

const props = defineProps<{
  state: MenuConfigState;
  /** null: produto novo. */
  productId: string | null;
  /** Produto novo: a categoria que já vem escolhida. */
  categoryId?: string | undefined;
}>();
const emit = defineEmits<{ created: [] }>();

const state = props.state;
const { menu, loading, saving, error, notice, canManage, load, save } = state;
const router = useRouter();
const session = useSessionStore();

const productId = props.productId;
/** O produto como está gravado; null: produto novo. */
const original = shallowRef<MenuProduct | null>(null);
const missing = ref(false);
const form = reactive<ProductFormValues>(emptyForm());
const saved = shallowRef<ProductFormValues>(cloneForm(form));
const submitted = ref(false);
const done = ref<string | null>(null);

const dirty = computed(() => isDirty(form, saved.value));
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
    toProductForm(current, product ?? undefined, defaultCategoryId(current, props.categoryId)),
  );
  saved.value = cloneForm(form);
  submitted.value = false;
}

const find = (id: string) => menu.value?.products.find((product) => product.id === id) ?? null;

onMounted(async () => {
  // Quem veio de um produto recém-criado traz o erro do meio da gravação.
  const nav = productId ? (window.history.state as { error?: string } | null) : null;
  // No modal o cardápio já vem carregado pela lista.
  if (!menu.value) await load();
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
    openDraft();
  }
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
/** As categorias e, por último, "+ Nova categoria" (decisão 184). */
const categorySelectOptions = computed(() =>
  canManage.value
    ? [...categoryOptions.value, { value: NEW_CATEGORY, label: '+ Nova categoria' }]
    : categoryOptions.value,
);

function onCategorySelect(value: string) {
  if (value === NEW_CATEGORY) newCategoryOpen.value = true;
  else pickCategory(value);
}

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

// Foto

const lock = computed(() =>
  photoLock({ creating: original.value === null, dirty: dirty.value, noun: 'produto' }),
);
const currentPhoto = computed(() => (productId ? (find(productId)?.photoUrl ?? null) : null));

/** Produto novo: a foto escolhida, que só sobe depois de criar (decisão 186). */
const stagedPhoto = shallowRef<Blob | null>(null);
const stagedUrl = ref<string | null>(null);
watch(stagedPhoto, (blob) => {
  if (stagedUrl.value) URL.revokeObjectURL(stagedUrl.value);
  stagedUrl.value = blob ? URL.createObjectURL(blob) : null;
});
onBeforeUnmount(() => {
  if (stagedUrl.value) URL.revokeObjectURL(stagedUrl.value);
  flushDraft();
});
/** Troca a chave para recriar o campo da foto vazio ("Criar e cadastrar outro"). */
const photoKey = ref(0);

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
const PRICE_MODES: { value: PriceMode; label: string }[] = [
  { value: 'tier', label: 'Faixa' },
  { value: 'own', label: 'Por tamanho' },
];
const tierLine = computed(() => (menu.value ? tierPriceLine(menu.value, form.tierId) : ''));
const singlePrice = computed(() => isSinglePrice(form, grid.value));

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

/** Envia a foto escolhida antes de criar e a liga ao produto criado. */
async function sendStagedPhoto(productId: string): Promise<boolean> {
  const blob = stagedPhoto.value;
  if (!blob) return true;
  return save(async () => {
    const key = await uploadImage(blob);
    await api.putMenuProductPhoto(productId, { key });
  });
}

async function create(next: 'list' | 'another') {
  const m = menu.value!;
  const name = form.name.trim();
  const box: { product: MenuProduct | null } = { product: null };
  const ok = await save(async () => {
    box.product = await api.createMenuProduct(toCreateProduct(form, m));
    if (form.optionGroupIds.length > 0) {
      await api.setMenuProductOptionGroups(box.product.id, { groupIds: [...form.optionGroupIds] });
    }
  });
  if (!box.product) return;
  const created = box.product;
  // O produto existe: não há mais o que perder ao sair, nem rascunho a guardar.
  saved.value = cloneForm(form);
  dropDraft();
  if (!ok) {
    await router.replace({
      path: `/cardapio/produtos/${created.id}`,
      state: { error: error.value ?? 'Não foi possível gravar tudo.' },
    });
    return;
  }
  if (!(await sendStagedPhoto(created.id))) {
    await router.replace({
      path: `/cardapio/produtos/${created.id}`,
      state: { error: 'Produto criado, mas a foto não subiu. Tente enviar de novo.' },
    });
    return;
  }
  if (next === 'list') {
    emit('created');
    return;
  }
  Object.assign(form, nextProductForm(menu.value ?? m, form));
  draftOn = true;
  hasDraft.value = false;
  photoHint.value = false;
  draftChanged.value = false;
  saved.value = cloneForm(form);
  submitted.value = false;
  stagedPhoto.value = null;
  photoKey.value += 1;
  Object.assign(sections, CLOSED);
  done.value = `${name} criado. Cadastre o próximo.`;
  // No modal rola o cartão; na página, a janela.
  const scroller = root.value?.closest<HTMLElement>('[data-scroll-top]');
  if (scroller) scroller.scrollTo?.({ top: 0 });
  else window.scrollTo({ top: 0 });
  await nextTick();
  nameInput.value?.focus();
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

async function submit(next: 'list' | 'another' = 'list') {
  if (!menu.value || saving.value) return;
  submitted.value = true;
  done.value = null;
  const found = productFormErrors(form, menu.value);
  if (Object.keys(found).length > 0) {
    for (const id of sectionsWithErrors(found)) sections[id] = true;
    error.value = 'Corrija os campos marcados.';
    return;
  }
  error.value = null;
  notice.value = null;
  if (original.value) await update(original.value);
  else await create(next);
}

/** Enter num campo de uma linha salva; nos selects com busca, Enter é do select. */
function onFormSubmit() {
  if (document.activeElement?.closest('.q-select')) return;
  void submit();
}

function discard() {
  fill(original.value);
  error.value = null;
  notice.value = null;
}

// Seções e prévia

const CLOSED: Record<ProductSectionId, boolean> = {
  details: false,
  options: false,
  featured: false,
};
const sections = reactive({ ...CLOSED });
const summaries = computed(() =>
  menu.value ? sectionSummaries(form, menu.value) : { details: '', options: '', featured: '' },
);
const preview = computed(() =>
  menu.value ? previewPrice(form, menu.value) : { cents: null, from: false },
);
const previewPhoto = computed(() => stagedUrl.value ?? currentPhoto.value);
const nameInput = ref<{ focus: () => void } | null>(null);
const root = ref<HTMLElement | null>(null);

// Rascunho (só ao criar)

const DRAFT_WAIT_MS = 400;
const key = computed(() => draftKey(session.me?.activeTenant?.id, session.me?.account.id));
/** A foto não entra no rascunho: com rascunho que tinha foto, a tela pede de novo. */
const photoHint = ref(false);
const draftChanged = ref(false);
const hasDraft = ref(false);
let draftOn = false;
let draftTimer: ReturnType<typeof setTimeout> | null = null;

const blankForm = () => toProductForm(menu.value!, undefined, form.categoryId);

/** Abre com o rascunho guardado, conferido contra o cardápio de hoje. */
function openDraft() {
  const draft = readDraft(key.value);
  if (draft) {
    const restored = restoreDraft(menu.value!, draft);
    Object.assign(form, restored.values);
    photoHint.value = draft.hadPhoto;
    draftChanged.value = restored.changed;
  }
  hasDraft.value = draft !== null;
  draftOn = true;
}

function flushDraft() {
  if (draftTimer) clearTimeout(draftTimer);
  draftTimer = null;
  if (!draftOn || !menu.value || productId) return;
  // Igual ao vazio da categoria: não há o que guardar.
  const empty = !isDirty(form, blankForm());
  hasDraft.value = !empty;
  if (empty) clearDraft(key.value);
  else writeDraft(key.value, form, stagedPhoto.value !== null || photoHint.value);
}

/** O produto existe (ou o rascunho foi descartado): apaga e para de gravar. */
function dropDraft() {
  if (draftTimer) clearTimeout(draftTimer);
  draftTimer = null;
  draftOn = false;
  hasDraft.value = false;
  clearDraft(key.value);
}

watch(
  [form, () => stagedPhoto.value, photoHint],
  () => {
    if (!draftOn || productId) return;
    hasDraft.value = isDirty(form, blankForm());
    if (draftTimer) clearTimeout(draftTimer);
    draftTimer = setTimeout(flushDraft, DRAFT_WAIT_MS);
  },
  { deep: true },
);
watch(stagedPhoto, (blob) => {
  if (blob) photoHint.value = false;
});

/** "Descartar rascunho": limpa os campos e apaga o que estava guardado. */
function discardDraft() {
  dropDraft();
  Object.assign(form, blankForm());
  stagedPhoto.value = null;
  photoHint.value = false;
  draftChanged.value = false;
  photoKey.value += 1;
  Object.assign(sections, CLOSED);
  submitted.value = false;
  error.value = null;
  draftOn = true;
}

defineExpose({ dirty, hasDraft, discardDraft, flush: flushDraft });
</script>

<template>
  <div ref="root" class="pfroot">
    <FfNotice v-if="draftChanged" tone="attention"
      >Parte do rascunho mudou no cardápio. Confira os campos.</FfNotice
    >
    <FfNotice v-if="done" tone="info">{{ done }}</FfNotice>
    <FfNotice v-if="notice" tone="attention">{{ notice }}</FfNotice>
    <FfNotice v-if="error" tone="error">
      {{ error }}
      <template v-if="!menu" #action
        ><q-btn class="ff-btn" label="Recarregar" @click="load" flat no-caps
      /></template>
    </FfNotice>
    <q-spinner v-if="loading && !menu" size="2em" aria-label="Carregando" />
    <FfNotice v-if="missing" tone="error">Produto não encontrado.</FfNotice>

    <div v-if="menu && !missing" class="pf-layout">
      <form class="pf" novalidate @submit.prevent="onFormSubmit">
        <FfCard class="pf__essentials">
          <div class="pf__ident">
            <ProductPhoto
              :key="photoKey"
              class="pf__photo"
              :url="currentPhoto"
              :hint="photoHint ? 'Escolha a foto de novo' : null"
              :creating="original === null"
              :can-manage="canManage"
              :busy="saving"
              :lock="original ? lock : null"
              :confirm="(key) => savePhoto(() => api.putMenuProductPhoto(original!.id, { key }))"
              :remove="() => savePhoto(() => api.deleteMenuProductPhoto(original!.id))"
              @staged="(blob) => (stagedPhoto = blob)"
            />
            <div class="pf__ident-fields">
              <FfField label="Nome" :error="errors.name">
                <template #default="{ id }">
                  <q-input
                    ref="nameInput"
                    v-model="form.name"
                    :for="id"
                    outlined
                    hide-bottom-space
                    maxlength="60"
                    :autofocus="productId === null && canManage"
                    :disable="readonly"
                    :error="errors.name !== undefined"
                  />
                </template>
              </FfField>
              <FfField label="Categoria" :error="errors.categoryId">
                <template #default="{ id }">
                  <q-select
                    :for="id"
                    :model-value="form.categoryId"
                    :options="categorySelectOptions"
                    emit-value
                    map-options
                    outlined
                    hide-bottom-space
                    :disable="readonly"
                    :error="errors.categoryId !== undefined"
                    @update:model-value="onCategorySelect"
                  >
                    <template #option="scope">
                      <q-item
                        v-bind="scope.itemProps"
                        :class="{ 'pf__new-category': scope.opt.value === NEW_CATEGORY }"
                      >
                        <q-item-section>{{ scope.opt.label }}</q-item-section>
                      </q-item>
                    </template>
                  </q-select>
                </template>
              </FfField>
            </div>
          </div>

          <div class="pf__price">
            <p v-if="form.categoryId === ''" class="pf__muted">
              Escolha a categoria para definir o preço.
            </p>

            <template v-else-if="grid">
              <div class="pf__price-head">
                <span class="pf__label">Preço</span>
                <div class="pf__modes" role="radiogroup" aria-label="Como o preço é definido">
                  <button
                    v-for="mode in PRICE_MODES"
                    :key="mode.value"
                    type="button"
                    role="radio"
                    class="pf__mode"
                    :aria-checked="form.priceMode === mode.value"
                    :disabled="readonly"
                    @click="form.priceMode = mode.value"
                  >
                    {{ mode.label }}
                  </button>
                </div>
              </div>
              <FfField
                v-if="form.priceMode === 'tier'"
                label="Faixa"
                :help="tierLine"
                :error="errors.tierId"
              >
                <template #default="{ id }">
                  <q-select
                    v-model="form.tierId"
                    :for="id"
                    :options="tierOptions"
                    emit-value
                    map-options
                    outlined
                    hide-bottom-space
                    :display-value="form.tierId ? undefined : 'Escolha a faixa'"
                    :disable="readonly"
                    :error="errors.tierId !== undefined"
                  />
                </template>
              </FfField>
              <p v-if="form.priceMode === 'tier' && tierOptions.length === 0" class="pf__muted">
                Esta grade ainda não tem faixas. Crie uma em
                <router-link to="/cardapio/configuracao?aba=faixas"
                  >Configuração › Faixas</router-link
                >
                ou escolha "Por tamanho".
              </p>
              <div v-if="form.priceMode === 'own'" class="pf__sizes">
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
            </template>

            <div v-else-if="singlePrice" class="pf__single">
              <FfField
                v-model="form.variants[0]!.price"
                class="pf__single-price"
                label="Preço"
                prefix="R$"
                inputmode="decimal"
                :error="errors['variant:0:price']"
                :disable="readonly"
              />
              <q-btn
                class="ff-btn"
                v-if="canManage"
                icon="add"
                label="Outra variação"
                @click="addVariant"
                flat
                no-caps
              />
            </div>

            <template v-else>
              <span class="pf__label">Variações</span>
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
                    <q-btn
                      class="ff-btn"
                      icon="arrow_upward"
                      :aria-label="`Subir ${row.name || 'variação'}`"
                      :disable="index === 0"
                      @click="moveVariant(index, true)"
                      flat
                      no-caps
                      round
                    />
                    <q-btn
                      class="ff-btn"
                      icon="arrow_downward"
                      :aria-label="`Descer ${row.name || 'variação'}`"
                      :disable="index === form.variants.length - 1"
                      @click="moveVariant(index, false)"
                      flat
                      no-caps
                      round
                    />
                    <q-btn
                      class="ff-btn"
                      v-if="row.id === null && form.variants.length > 1"
                      icon="close"
                      :aria-label="`Remover ${row.name || 'variação'}`"
                      @click="removeVariant(index)"
                      flat
                      no-caps
                      round
                    />
                  </div>
                </li>
              </ol>
              <div v-if="canManage">
                <q-btn
                  class="ff-btn"
                  icon="add"
                  label="Outra variação"
                  :disable="form.variants.length >= MAX_VARIANTS"
                  @click="addVariant"
                  flat
                  no-caps
                />
              </div>
              <p class="pf__muted">
                Com uma variação ativa só, a loja não mostra o rótulo ("{{
                  DEFAULT_VARIANT_NAME
                }}"). Para tirar uma variação do cardápio, desative-a.
              </p>
            </template>
          </div>
        </FfCard>

        <FfCard class="pf__more">
          <ProductSection
            v-model:open="sections.details"
            title="Descrição e ingredientes"
            :summary="summaries.details"
          >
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
              </template>
            </FfField>
            <FfField
              label="Ingredientes"
              help="Escolha na lista ou digite um nome novo e aperte Enter para criar."
            >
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
          </ProductSection>

          <ProductSection
            v-model:open="sections.options"
            title="Adicionais"
            :summary="summaries.options"
          >
            <div v-if="inherited.length > 0" class="pf__inherited-box">
              <p class="pf__subtitle">Da categoria</p>
              <p class="pf__inherited">{{ inherited.map((group) => group.name).join(', ') }}</p>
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
                  emit-value
                  map-options
                  outlined
                  hide-bottom-space
                  :display-value="
                    form.optionGroupIds.length === 0 ? 'Nenhum grupo extra' : undefined
                  "
                  :disable="readonly || groupOptions.length === 0"
                />
              </template>
            </FfField>
            <ol
              v-if="form.optionGroupIds.length > 1"
              class="pf__links"
              aria-label="Ordem dos adicionais"
            >
              <li v-for="(groupId, index) in form.optionGroupIds" :key="groupId" class="pf__link">
                <span class="pf__link-name">{{ groupLabel(groupId) }}</span>
                <template v-if="canManage">
                  <q-btn
                    class="ff-btn"
                    icon="arrow_upward"
                    :aria-label="`Subir ${groupLabel(groupId)}`"
                    :disable="index === 0"
                    @click="form.optionGroupIds = moveUp(form.optionGroupIds, index)"
                    flat
                    no-caps
                    round
                  />
                  <q-btn
                    class="ff-btn"
                    icon="arrow_downward"
                    :aria-label="`Descer ${groupLabel(groupId)}`"
                    :disable="index === form.optionGroupIds.length - 1"
                    @click="form.optionGroupIds = moveDown(form.optionGroupIds, index)"
                    flat
                    no-caps
                    round
                  />
                </template>
              </li>
            </ol>
          </ProductSection>

          <ProductSection
            v-model:open="sections.featured"
            title="Destaque"
            :summary="summaries.featured"
          >
            <FfSwitchRow
              v-model="form.featured"
              title="Destaque"
              help="Aparece primeiro na categoria."
              :disable="readonly"
            />
          </ProductSection>
        </FfCard>

        <!-- Enter num campo de uma linha envia o formulário. -->
        <button type="submit" class="pf__hidden-submit" tabindex="-1" aria-hidden="true" />

        <FfSaveBar
          v-if="canManage"
          :dirty="original === null || dirty"
          :saving="saving"
          :text="original ? 'Alterações não salvas' : ''"
          :hide-discard="original === null"
          :save-label="original ? 'Salvar alterações' : 'Criar produto'"
          @save="submit()"
          @discard="discard"
        >
          <template v-if="original === null" #extra>
            <q-btn
              class="ff-btn"
              :label="$q.screen.lt.sm ? 'Criar e novo' : 'Criar e cadastrar outro'"
              :disable="saving"
              @click="submit('another')"
              outline
              no-caps
            />
          </template>
        </FfSaveBar>
      </form>

      <ProductStorePreview
        class="pf-layout__preview"
        :name="form.name"
        :description="form.description"
        :photo-url="previewPhoto"
        :price-cents="preview.cents"
        :from="preview.from"
      />
    </div>

    <NewCategoryDialog v-model="newCategoryOpen" :state="state" @created="onCategoryCreated" />
  </div>
</template>

<style scoped>
.pf-layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 24px;
  align-items: start;
}

.pf-layout__preview {
  display: none;
}

/* Desktop: o formulário até 760 px e a prévia de 320 px, presa ao rolar (decisão 185). */
@media (min-width: 1024px) {
  .pf-layout {
    grid-template-columns: minmax(0, 760px) 320px;
  }

  .pf-layout__preview {
    position: sticky;
    top: 24px;
    display: flex;
  }
}

.pf a {
  color: var(--ff-primary);
}

.pf__ident {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  gap: 20px;
  align-items: start;
}

.pf__ident-fields {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.pf__photo {
  --pp-size: 160px;
}

@media (max-width: 599px) {
  .pf__ident {
    gap: 14px;
  }

  .pf__photo {
    --pp-size: 96px;
  }
}

.pf__price {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding-top: 20px;
  border-top: 1px solid var(--ff-border);
}

.pf__price-head {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 16px;
  align-items: center;
  justify-content: space-between;
}

.pf__label {
  font-size: 15px;
  font-weight: 600;
}

.pf__modes {
  display: inline-flex;
  padding: 3px;
  border-radius: 999px;
  background: var(--ff-bg);
}

.pf__mode {
  min-height: 34px;
  padding: 0 16px;
  border: 0;
  border-radius: 999px;
  background: none;
  color: var(--ff-text-secondary);
  font: inherit;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
}

.pf__mode[aria-checked='true'] {
  background: var(--ff-surface);
  color: var(--ff-text);
  box-shadow: 0 1px 3px rgb(20 20 40 / 12%);
}

.pf__mode:focus-visible {
  outline: 2px solid var(--ff-primary);
  outline-offset: 1px;
}

.pf__single {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 16px;
  align-items: flex-end;
}

.pf__single-price {
  flex: 0 1 220px;
}

.pf__new-category {
  border-top: 1px solid var(--ff-border);
  color: var(--ff-text-secondary);
  font-weight: 600;
}

.pf__more :deep(.ff-card__body) {
  gap: 0;
}

.pf__more {
  padding-block: 8px;
}

.pf__hidden-submit {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
  border: 0;
  padding: 0;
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

.pf__inherited-box {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.pf__inherited {
  margin: 0;
  font-size: 14px;
}

.pf__error {
  margin: 0;
  font-size: 13px;
  color: var(--ff-error);
}

.pf__sizes {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
  gap: 16px;
}

.pf__size--off {
  opacity: 0.6;
}

.pf__variants,
.pf__links {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 0;
  margin: 0;
  list-style: none;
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
  margin-left: auto;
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
</style>
