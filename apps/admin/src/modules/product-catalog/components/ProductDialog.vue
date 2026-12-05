<script setup lang="ts">
import type { Product, ProductVariant } from '@foodflow/contracts';
import { computed, reactive, ref, watch } from 'vue';
import { api } from '../../../boot/api';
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
  <q-dialog v-model="open">
    <q-card style="width: 640px; max-width: 100%">
      <q-card-section class="text-h6">
        {{ current ? `Produto: ${current.name}` : 'Novo produto' }}
      </q-card-section>

      <q-card-section class="q-pt-none">
        <!-- Os avisos da página ficam atrás do diálogo: aparecem aqui também. -->
        <q-banner v-if="notice" class="bg-orange-1 q-mb-md" role="alert">{{ notice }}</q-banner>
        <q-banner v-if="error" class="bg-red-1 text-negative q-mb-md" role="alert">
          {{ error }}
        </q-banner>

        <!-- Dados (e, na criação, as variações) -->
        <div class="text-subtitle2 q-mb-sm">Dados</div>
        <q-banner v-if="formError" class="bg-red-1 text-negative q-mb-sm" role="alert">
          {{ formError }}
        </q-banner>
        <q-form class="column q-gutter-y-sm" @submit.prevent="creating ? create() : saveData()">
          <q-select
            v-model="form.categoryId"
            label="Categoria"
            emit-value
            map-options
            :options="categoryOptions"
            :disable="!canManage"
          />
          <q-input v-model="form.name" label="Nome" :disable="!canManage" />
          <q-input
            v-model="form.description"
            label="Descrição"
            type="textarea"
            autogrow
            :disable="!canManage"
          />
          <q-toggle v-model="form.featured" label="Destaque" :disable="!canManage" />
          <q-toggle
            v-if="current"
            :model-value="current.active"
            label="Ativo"
            :disable="!canManage || saving"
            @update:model-value="(active: boolean) => setActive(current!, active)"
          />

          <template v-if="creating">
            <div class="text-subtitle2">Variações</div>
            <div v-for="(row, index) in form.variants" :key="index" class="row q-gutter-sm no-wrap">
              <q-input v-model="row.name" dense class="col" label="Nome da variação" />
              <q-input
                v-model="row.price"
                dense
                style="width: 110px"
                label="Preço"
                inputmode="decimal"
              />
              <q-btn
                flat
                round
                dense
                icon="delete"
                aria-label="Remover variação"
                :disable="form.variants.length === 1"
                @click="removeRow(index)"
              />
            </div>
            <div><q-btn flat color="primary" label="+ variação" @click="addRow" /></div>
          </template>

          <div v-if="canManage" class="row q-gutter-sm justify-end">
            <q-btn v-close-popup flat label="Fechar" />
            <q-btn
              type="submit"
              color="primary"
              :label="creating ? 'Criar' : 'Salvar'"
              :loading="saving"
            />
          </div>
          <div v-else class="row justify-end">
            <q-btn v-close-popup flat label="Fechar" />
          </div>
        </q-form>
      </q-card-section>

      <q-separator />
      <q-card-section>
        <p v-if="lock" class="text-grey-8">{{ lock }}</p>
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
      </q-card-section>

      <template v-if="current">
        <q-separator />
        <q-card-section>
          <div class="text-subtitle2 q-mb-sm">Variações</div>
          <q-banner v-if="variantMessage" class="bg-red-1 text-negative q-mb-sm" role="alert">
            {{ variantMessage }}
          </q-banner>
          <div
            v-for="(variant, index) in current.variants"
            :key="variant.id"
            class="row items-center q-gutter-sm no-wrap q-mb-xs"
          >
            <q-input
              v-model="variantDrafts[variant.id]!.name"
              dense
              class="col"
              label="Nome"
              :disable="!canManage || saving"
            />
            <q-input
              v-model="variantDrafts[variant.id]!.price"
              dense
              style="width: 100px"
              label="Preço"
              inputmode="decimal"
              :disable="!canManage || saving"
            />
            <q-toggle
              v-model="variantDrafts[variant.id]!.active"
              label="Ativa"
              :aria-label="`${variant.name}: ativa`"
              :disable="!canManage || saving"
            />
            <template v-if="canManage">
              <q-btn
                dense
                color="primary"
                label="Salvar"
                :aria-label="`Salvar variação ${variant.name}`"
                :disable="saving"
                @click="saveVariant(variant)"
              />
              <q-btn
                flat
                round
                dense
                icon="arrow_upward"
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
              <q-btn
                flat
                round
                dense
                icon="arrow_downward"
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
          <div v-if="canManage" class="row items-center q-gutter-sm no-wrap q-mt-sm">
            <q-input
              v-model="newVariant.name"
              dense
              class="col"
              label="Nova variação"
              :disable="saving"
            />
            <q-input
              v-model="newVariant.price"
              dense
              style="width: 100px"
              label="Preço"
              inputmode="decimal"
              :disable="saving"
            />
            <q-btn dense color="primary" label="Adicionar" :disable="saving" @click="addVariant" />
          </div>
        </q-card-section>

        <q-separator />
        <q-card-section>
          <div class="text-subtitle2 q-mb-sm">Adicionais do produto</div>
          <p v-if="linked.length === 0" class="text-grey-8">Nenhum grupo ligado.</p>
          <div v-for="(id, index) in linked" :key="id" class="row items-center no-wrap">
            <div class="col">{{ groupName(id) }}</div>
            <template v-if="canManage">
              <q-btn
                flat
                round
                dense
                icon="arrow_upward"
                :aria-label="`Subir ${groupName(id)}`"
                :disable="saving || index === 0"
                @click="linked = moveUp(linked, index)"
              />
              <q-btn
                flat
                round
                dense
                icon="arrow_downward"
                :aria-label="`Descer ${groupName(id)}`"
                :disable="saving || index === linked.length - 1"
                @click="linked = moveDown(linked, index)"
              />
              <q-btn
                flat
                round
                dense
                icon="close"
                :aria-label="`Remover ${groupName(id)}`"
                :disable="saving"
                @click="unlink(id)"
              />
            </template>
          </div>
          <div v-if="canManage" class="row items-center q-gutter-sm q-mt-sm">
            <q-select
              v-model="picked"
              dense
              class="col"
              label="Incluir grupo"
              emit-value
              map-options
              :options="availableGroups"
              :disable="saving || availableGroups.length === 0"
              @update:model-value="link"
            />
            <q-btn
              color="primary"
              label="Salvar adicionais"
              :loading="saving"
              @click="saveGroups(current)"
            />
          </div>
        </q-card-section>
      </template>
    </q-card>
  </q-dialog>
</template>
