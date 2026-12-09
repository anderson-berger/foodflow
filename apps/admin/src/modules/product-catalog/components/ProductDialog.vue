<script setup lang="ts">
import type { Product, ProductVariant } from '@foodflow/contracts';
import { computed, reactive, ref, watch } from 'vue';
import { api } from '../../../boot/api';
import FfButton from '../../../components/ui/FfButton.vue';
import FfField from '../../../components/ui/FfField.vue';
import FfNotice from '../../../components/ui/FfNotice.vue';
import FfSwitchRow from '../../../components/ui/FfSwitchRow.vue';
import ImageSlot from '../../../images/ImageSlot.vue';
import { photoLock } from '../../../images/photo-lock';
import {
  productChanges,
  productFormError,
  toCreateProductInput,
  toProductForm,
} from '../product-form';
import { moveDown, moveUp } from '../reorder';
import type { ProductCatalogState } from '../useProductCatalog';
import { toVariantForm, toVariantInput, variantChanges, variantError } from '../variant-form';

const open = defineModel<boolean>({ required: true });
/** null: o diálogo está criando. */
const productId = defineModel<string | null>('productId', { required: true });
const props = defineProps<{ state: ProductCatalogState }>();
const { catalog, saving, error, notice, canManage, save } = props.state;

const current = computed<Product | null>(
  () => catalog.value?.products.find((product) => product.id === productId.value) ?? null,
);
const creating = computed(() => current.value === null);
const categoryOptions = computed(() =>
  (catalog.value?.categories ?? []).map((category) => ({
    label: category.active ? category.name : `${category.name} (inativa)`,
    value: category.id,
  })),
);

const form = reactive(toProductForm());
const formError = ref<string | null>(null);

// Dados do formulário recomeçam do gravado ao abrir e quando a versão do produto muda.
watch(
  [open, () => productId.value, () => current.value?.version],
  () => {
    if (!open.value) return;
    formError.value = null;
    Object.assign(form, toProductForm(current.value ?? undefined, catalog.value ?? undefined));
  },
  { immediate: true },
);

// ── Foto ───────────────────────────────────────────────────────────

// A foto soma 1 no version e o formulário recarrega: só muda sem alteração pendente.
const lock = computed(() =>
  photoLock({
    creating: creating.value,
    dirty: current.value !== null && productChanges(current.value, form) !== null,
    noun: 'produto',
  }),
);

// ── Variações ──────────────────────────────────────────────────────

const variantDrafts = reactive<
  Record<string, { version: number; name: string; price: string; active: boolean }>
>({});
watch(
  current,
  (product) => {
    for (const variant of product?.variants ?? []) {
      if (variantDrafts[variant.id]?.version === variant.version) continue;
      variantDrafts[variant.id] = {
        version: variant.version,
        active: variant.active,
        ...toVariantForm(variant),
      };
    }
  },
  { immediate: true },
);
const newVariant = reactive(toVariantForm());
const variantMessage = ref<string | null>(null);

function addRow() {
  form.variants.push({ name: '', price: '' });
}
function removeRow(index: number) {
  if (form.variants.length > 1) form.variants.splice(index, 1);
}

async function create() {
  formError.value = productFormError(form, true);
  if (formError.value) return;
  let created: Product | undefined;
  const ok = await save(async () => {
    created = await api.createProduct(toCreateProductInput(form));
  });
  // Criado: o diálogo passa para o modo de edição do produto.
  if (ok && created) productId.value = created.id;
}

function saveData() {
  const product = current.value;
  if (!product) return;
  formError.value = productFormError(form, false);
  if (formError.value) return;
  const changes = productChanges(product, form);
  if (changes)
    void save(() => api.updateProduct(product.id, { version: product.version, ...changes }));
}

const setActive = (product: Product, active: boolean) =>
  save(() => api.updateProduct(product.id, { version: product.version, active }));

function saveVariant(variant: ProductVariant) {
  const draft = variantDrafts[variant.id]!;
  variantMessage.value = variantError(draft);
  if (variantMessage.value) return;
  const changes = {
    ...variantChanges(variant, draft),
    ...(draft.active !== variant.active && { active: draft.active }),
  };
  if (Object.keys(changes).length === 0) return;
  void save(() => api.updateProductVariant(variant.id, { version: variant.version, ...changes }));
}

async function addVariant() {
  const product = current.value;
  if (!product) return;
  variantMessage.value = variantError(newVariant);
  if (variantMessage.value) return;
  if (await save(() => api.createProductVariant(product.id, toVariantInput(newVariant)))) {
    Object.assign(newVariant, toVariantForm());
  }
}

const moveVariant = (product: Product, ids: string[]) =>
  save(() => api.reorderProductVariants(product.id, ids));

// ── Adicionais do produto ──────────────────────────────────────────

const linked = ref<string[]>([]);
const picked = ref<string | null>(null);
watch(
  () => current.value?.optionGroupIds.join(',') ?? '',
  () => {
    linked.value = [...(current.value?.optionGroupIds ?? [])];
  },
  { immediate: true },
);
const groupName = (id: string) =>
  catalog.value?.optionGroups.find((group) => group.id === id)?.name ?? id;
const availableGroups = computed(() =>
  (catalog.value?.optionGroups ?? [])
    .filter((group) => !linked.value.includes(group.id))
    .map((group) => ({ label: group.name, value: group.id })),
);

function link() {
  if (picked.value) linked.value = [...linked.value, picked.value];
  picked.value = null;
}
const unlink = (id: string) => (linked.value = linked.value.filter((entry) => entry !== id));
const saveGroups = (product: Product) =>
  save(() => api.setProductOptionGroups(product.id, linked.value));
</script>

<template>
  <q-dialog v-model="open" :maximized="$q.screen.lt.sm">
    <q-card class="dialog-card">
      <q-card-section class="dialog-card__head">
        <h2 class="dialog-card__title">
          {{ current ? `Produto: ${current.name}` : 'Novo produto' }}
        </h2>
      </q-card-section>

      <q-card-section class="dialog-card__body">
        <!-- Os avisos da página ficam atrás do diálogo: aparecem aqui também. -->
        <FfNotice v-if="notice" tone="attention">{{ notice }}</FfNotice>
        <FfNotice v-if="error" tone="error">{{ error }}</FfNotice>

        <!-- Dados (e, na criação, as variações) -->
        <section class="product-section">
          <h3 class="product-section__title">Dados</h3>
          <FfNotice v-if="formError" tone="error">{{ formError }}</FfNotice>
          <form
            id="product-form"
            class="product-section__fields"
            @submit.prevent="creating ? create() : saveData()"
          >
            <FfField label="Categoria">
              <template #default="{ id }">
                <q-select
                  :for="id"
                  v-model="form.categoryId"
                  outlined
                  emit-value
                  map-options
                  :options="categoryOptions"
                  :disable="!canManage"
                  hide-bottom-space
                />
              </template>
            </FfField>
            <FfField v-model="form.name" label="Nome" :disable="!canManage" />
            <FfField label="Descrição">
              <template #default="{ id }">
                <q-input
                  :for="id"
                  v-model="form.description"
                  type="textarea"
                  outlined
                  autogrow
                  :disable="!canManage"
                  hide-bottom-space
                />
              </template>
            </FfField>
            <FfSwitchRow
              v-model="form.featured"
              title="Destaque"
              help="Aparece primeiro na loja."
              :disable="!canManage"
            />
            <FfSwitchRow
              v-if="current"
              :model-value="current.active"
              title="Ativo"
              help="Desativado, o produto some da loja."
              :disable="!canManage || saving"
              @update:model-value="(active: boolean) => setActive(current!, active)"
            />

            <template v-if="creating">
              <h3 class="product-section__title">Variações</h3>
              <div v-for="(row, index) in form.variants" :key="index" class="variant-row">
                <FfField v-model="row.name" label="Nome da variação" />
                <FfField v-model="row.price" label="Preço" prefix="R$" inputmode="decimal" />
                <FfButton
                  variant="text"
                  icon="delete"
                  icon-only
                  aria-label="Remover variação"
                  :disable="form.variants.length === 1"
                  @click="removeRow(index)"
                />
              </div>
              <div><FfButton variant="tonal" icon="add" label="Variação" @click="addRow" /></div>
            </template>
          </form>
        </section>

        <section class="product-section product-photo">
          <p v-if="lock" class="product-section__hint">{{ lock }}</p>
          <ImageSlot
            kind="photo"
            label="Foto"
            empty-label="Sem foto"
            :url="current?.photoUrl ?? null"
            :can-manage="canManage && lock === null"
            :busy="saving || lock !== null"
            :confirm="(key) => save(() => api.putProductPhoto(current!.id, { key }))"
            :remove="() => save(() => api.deleteProductPhoto(current!.id))"
          />
        </section>

        <template v-if="current">
          <section class="product-section">
            <h3 class="product-section__title">Variações</h3>
            <FfNotice v-if="variantMessage" tone="error">{{ variantMessage }}</FfNotice>
            <div
              v-for="(variant, index) in current.variants"
              :key="variant.id"
              class="variant-card"
            >
              <div class="variant-row">
                <FfField
                  v-model="variantDrafts[variant.id]!.name"
                  label="Nome"
                  :disable="!canManage || saving"
                />
                <FfField
                  v-model="variantDrafts[variant.id]!.price"
                  label="Preço"
                  prefix="R$"
                  inputmode="decimal"
                  :disable="!canManage || saving"
                />
              </div>
              <div class="variant-card__tools">
                <q-toggle
                  v-model="variantDrafts[variant.id]!.active"
                  color="primary"
                  label="Ativa"
                  :aria-label="`${variant.name}: ativa`"
                  :disable="!canManage || saving"
                />
                <template v-if="canManage">
                  <FfButton
                    variant="tonal"
                    label="Salvar"
                    :aria-label="`Salvar variação ${variant.name}`"
                    :disable="saving"
                    @click="saveVariant(variant)"
                  />
                  <FfButton
                    variant="text"
                    icon="arrow_upward"
                    icon-only
                    :aria-label="`Subir ${variant.name}`"
                    :disable="saving || index === 0"
                    @click="
                      moveVariant(
                        current,
                        moveUp(
                          current.variants.map((v) => v.id),
                          index,
                        ),
                      )
                    "
                  />
                  <FfButton
                    variant="text"
                    icon="arrow_downward"
                    icon-only
                    :aria-label="`Descer ${variant.name}`"
                    :disable="saving || index === current.variants.length - 1"
                    @click="
                      moveVariant(
                        current,
                        moveDown(
                          current.variants.map((v) => v.id),
                          index,
                        ),
                      )
                    "
                  />
                </template>
              </div>
            </div>
            <div v-if="canManage" class="variant-card">
              <div class="variant-row">
                <FfField v-model="newVariant.name" label="Nova variação" :disable="saving" />
                <FfField
                  v-model="newVariant.price"
                  label="Preço"
                  prefix="R$"
                  inputmode="decimal"
                  :disable="saving"
                />
              </div>
              <div class="variant-card__tools">
                <FfButton variant="tonal" label="Adicionar" :disable="saving" @click="addVariant" />
              </div>
            </div>
          </section>

          <section class="product-section">
            <h3 class="product-section__title">Adicionais do produto</h3>
            <p v-if="linked.length === 0" class="product-section__hint">Nenhum grupo ligado.</p>
            <div v-for="(id, index) in linked" :key="id" class="linked-row">
              <span class="linked-row__name">{{ groupName(id) }}</span>
              <template v-if="canManage">
                <FfButton
                  variant="text"
                  icon="arrow_upward"
                  icon-only
                  :aria-label="`Subir ${groupName(id)}`"
                  :disable="saving || index === 0"
                  @click="linked = moveUp(linked, index)"
                />
                <FfButton
                  variant="text"
                  icon="arrow_downward"
                  icon-only
                  :aria-label="`Descer ${groupName(id)}`"
                  :disable="saving || index === linked.length - 1"
                  @click="linked = moveDown(linked, index)"
                />
                <FfButton
                  variant="text"
                  icon="close"
                  icon-only
                  :aria-label="`Remover ${groupName(id)}`"
                  :disable="saving"
                  @click="unlink(id)"
                />
              </template>
            </div>
            <template v-if="canManage">
              <FfField label="Incluir grupo">
                <template #default="{ id }">
                  <q-select
                    :for="id"
                    v-model="picked"
                    outlined
                    emit-value
                    map-options
                    :options="availableGroups"
                    :disable="saving || availableGroups.length === 0"
                    hide-bottom-space
                    @update:model-value="link"
                  />
                </template>
              </FfField>
              <div>
                <FfButton
                  variant="tonal"
                  label="Salvar adicionais"
                  :loading="saving"
                  @click="saveGroups(current)"
                />
              </div>
            </template>
          </section>
        </template>
      </q-card-section>

      <q-card-actions align="right" class="dialog-card__actions">
        <FfButton v-close-popup variant="secondary" label="Fechar" />
        <FfButton
          v-if="canManage"
          type="submit"
          form="product-form"
          :label="creating ? 'Criar' : 'Salvar'"
          :loading="saving"
        />
      </q-card-actions>
    </q-card>
  </q-dialog>
</template>

<style scoped>
.dialog-card {
  display: flex;
  flex-direction: column;
  width: min(640px, 94vw);
  max-height: 92vh;
  border-radius: var(--ff-radius-card);
}

.dialog-card__title {
  margin: 0;
  font-size: 20px;
  font-weight: 700;
}

.dialog-card__body {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  gap: 28px;
  overflow-y: auto;
}

.dialog-card__actions {
  flex: 0 0 auto;
  gap: 8px;
  padding: 12px 16px 20px;
  border-top: 1px solid var(--ff-divider);
}

.product-section {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.product-section__fields {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.product-section__title {
  margin: 0;
  font-family: 'DM Sans Variable', system-ui, sans-serif;
  font-size: 17px;
  font-weight: 700;
  line-height: 1.3;
}

.product-section__hint {
  margin: 0;
  font-size: 13px;
  color: var(--ff-text-3);
}

.product-photo :deep(h2) {
  margin: 0 0 8px;
  font-family: 'DM Sans Variable', system-ui, sans-serif;
  font-size: 17px;
  font-weight: 700;
  line-height: 1.3;
}

.variant-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 140px auto;
  gap: 12px;
  align-items: end;
}

.variant-card .variant-row {
  grid-template-columns: minmax(0, 1fr) 140px;
}

.variant-card {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px;
  border: 1px solid var(--ff-divider);
  border-radius: 14px;
}

.variant-card__tools {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}

.linked-row {
  display: flex;
  gap: 4px;
  align-items: center;
}

.linked-row__name {
  flex: 1;
  min-width: 0;
  font-weight: 600;
}

@media (max-width: 599px) {
  .dialog-card {
    width: 100%;
    max-height: none;
  }

  .variant-row,
  .variant-card .variant-row {
    grid-template-columns: minmax(0, 1fr) 110px;
  }

  .variant-row > :last-child:not(.ff-field) {
    grid-column: 1 / -1;
    justify-self: end;
  }
}
</style>
