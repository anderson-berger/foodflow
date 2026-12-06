<script setup lang="ts">
import { symRoundedClose } from '@quasar/extras/material-symbols-rounded';
// O diálogo do produto (spec 004, 10.2). As regras são do useProductBuilder e do useAddProduct.
import { computed, effectScope, onScopeDispose, shallowRef, watch, type EffectScope } from 'vue';
import {
  formatCents,
  useAddProduct,
  useProductBuilder,
  useStorefrontStore,
  type AddProduct,
  type ProductBuilder,
} from '@foodflow/store-core';
import SoldOutBadge from '../../../components/SoldOutBadge.vue';

const props = defineProps<{ productId: string | null }>();
const emit = defineEmits<{ close: [] }>();

const storefront = useStorefrontStore();

const builder = shallowRef<ProductBuilder | null>(null);
const addProduct = shallowRef<AddProduct | null>(null);
// O estado nasce num escopo próprio, parado ao fechar (como o BuilderPage faz).
let scope: EffectScope | null = null;
function stop() {
  scope?.stop();
  scope = null;
  builder.value = null;
  addProduct.value = null;
}
onScopeDispose(stop);

watch(
  () => props.productId,
  (id) => {
    stop();
    if (id === null || !storefront.products) return;
    scope = effectScope();
    scope.run(() => {
      const created = useProductBuilder(
        computed(() => storefront.products!),
        id,
      );
      addProduct.value = useAddProduct(created);
      builder.value = created;
    });
  },
  { immediate: true },
);

const product = computed(() => builder.value?.product.value);
const variants = computed(() => product.value?.variants ?? []);
const sending = computed(() => addProduct.value?.status.value === 'sending');
const message = computed(() => addProduct.value?.message.value);
const totalCents = computed(() => {
  const result = builder.value?.result.value;
  return result?.ok ? result.quote.totalCents : null;
});

const hintOf = (group: { minSelect: number; maxSelect: number }) => {
  if (group.minSelect === 0) {
    return group.maxSelect > 1 ? `Opcional, escolha até ${group.maxSelect}` : 'Opcional';
  }
  return group.maxSelect === 1 ? 'Escolha 1' : `Escolha até ${group.maxSelect}`;
};

const priceOf = (cents: number) => (cents > 0 ? `+ ${formatCents(cents)}` : null);

const chosenIds = (group: { items: { id: string }[] }) =>
  group.items.map((item) => item.id).filter((id) => builder.value?.options.value.has(id));

const isFull = (group: { items: { id: string }[]; maxSelect: number }) =>
  chosenIds(group).length >= group.maxSelect;

/** O "Nenhuma opção" de um grupo opcional de escolha única: um rádio não se desmarca sozinho. */
function clear(group: { items: { id: string }[] }) {
  chosenIds(group).forEach((id) => builder.value?.toggleOption(id));
}

async function add() {
  if ((await addProduct.value!.add()) === 'added') emit('close');
}
</script>

<template>
  <q-dialog
    :model-value="productId !== null"
    position="bottom"
    @update:model-value="!$event && emit('close')"
  >
    <q-card v-if="builder && product" class="dialog">
      <q-card-section class="row items-start justify-between no-wrap">
        <div class="dialog__heading">
          <h2 class="dialog__title">{{ product.name }}</h2>
          <p v-if="product.description" class="dialog__description">{{ product.description }}</p>
        </div>
        <q-btn v-close-popup flat round dense :icon="symRoundedClose" aria-label="Fechar" />
      </q-card-section>

      <q-card-section class="dialog__body">
        <section v-if="variants.length > 1" class="group">
          <h3 class="group__title">Tamanho</h3>
          <div role="radiogroup" aria-label="Tamanho">
            <div v-for="variant in variants" :key="variant.id" class="option">
              <q-radio
                class="option__control"
                :model-value="builder.variantId.value"
                :val="variant.id"
                :disable="variant.soldOut"
                @update:model-value="builder.selectVariant(variant.id)"
              >
                <span class="option__name">
                  {{ variant.name }} · {{ formatCents(variant.priceCents) }}
                </span>
                <SoldOutBadge v-if="variant.soldOut" />
              </q-radio>
            </div>
          </div>
        </section>

        <section v-for="group in builder.groups.value" :key="group.id" class="group">
          <h3 class="group__title">{{ group.name }}</h3>
          <p class="group__hint">{{ hintOf(group) }}</p>
          <div v-if="group.maxSelect === 1" role="radiogroup" :aria-label="group.name">
            <div v-if="group.minSelect === 0" class="option">
              <q-radio
                class="option__control"
                :model-value="chosenIds(group)[0] ?? ''"
                val=""
                label="Nenhuma opção"
                @update:model-value="clear(group)"
              />
            </div>
            <div v-for="item in group.items" :key="item.id" class="option">
              <q-radio
                class="option__control"
                :model-value="chosenIds(group)[0] ?? ''"
                :val="item.id"
                :disable="item.soldOut"
                @update:model-value="builder.toggleOption(item.id)"
              >
                <span class="option__name">{{ item.name }}</span>
                <span v-if="priceOf(item.priceCents)" class="option__price">
                  {{ priceOf(item.priceCents) }}
                </span>
                <SoldOutBadge v-if="item.soldOut" />
              </q-radio>
            </div>
          </div>
          <div v-else role="group" :aria-label="group.name">
            <div v-for="item in group.items" :key="item.id" class="option">
              <q-checkbox
                class="option__control"
                :model-value="builder.options.value.has(item.id)"
                :disable="item.soldOut || (isFull(group) && !builder.options.value.has(item.id))"
                @update:model-value="builder.toggleOption(item.id)"
              >
                <span class="option__name">{{ item.name }}</span>
                <span v-if="priceOf(item.priceCents)" class="option__price">
                  {{ priceOf(item.priceCents) }}
                </span>
                <SoldOutBadge v-if="item.soldOut" />
              </q-checkbox>
            </div>
          </div>
        </section>
      </q-card-section>

      <q-card-section class="dialog__footer">
        <q-banner v-if="message" class="q-mb-sm" dense rounded role="alert">
          {{ message }}
        </q-banner>
        <q-btn
          class="full-width"
          unelevated
          no-caps
          color="primary"
          size="lg"
          :disable="totalCents === null || sending"
          :loading="sending"
          @click="add"
        >
          <span>Adicionar</span>
          {{ ' ' }}
          <span v-if="totalCents !== null" class="q-ml-sm">{{ formatCents(totalCents) }}</span>
        </q-btn>
      </q-card-section>
    </q-card>
  </q-dialog>
</template>

<style scoped>
.dialog {
  width: 100%;
  max-width: 640px;
}

.dialog__heading {
  min-width: 0;
  overflow-wrap: anywhere;
}

.dialog__title {
  margin: 0;
  font-size: 1.25rem;
  font-weight: 700;
  line-height: 1.4;
}

.dialog__description {
  margin: 4px 0 0;
  color: var(--ff-color-text-muted);
}

.dialog__body {
  padding-top: 0;
}

.group {
  margin-bottom: 16px;
}

.group__title {
  margin: 0;
  font-size: 1.05rem;
  font-weight: 700;
  line-height: 1.4;
}

.group__hint {
  margin: 0 0 8px;
  color: var(--ff-color-text-muted);
}

.option {
  margin-bottom: 8px;
  padding: 4px 8px;
  border: 1px solid var(--ff-color-border);
  border-radius: 12px;
  background: var(--ff-color-surface);
  overflow-wrap: anywhere;
}

.option__control {
  display: flex;
}

.option__control :deep(.q-radio__label),
.option__control :deep(.q-checkbox__label) {
  display: flex;
  flex: 1;
  align-items: center;
  gap: 12px;
  min-width: 0;
}

.option__name {
  flex: 1;
}

.option__price {
  flex: 0 0 auto;
  font-weight: 500;
}

.dialog__footer {
  border-top: 1px solid var(--ff-color-border);
}
</style>
