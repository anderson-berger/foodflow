<script setup lang="ts">
// A camada do produto (spec 003, 7.2). As regras são do useProductBuilder e do useAddProduct.
import { computed, effectScope, onScopeDispose, shallowRef, watch, type EffectScope } from 'vue';
import {
  MAX_ITEM_QUANTITY,
  formatCents,
  useAddProduct,
  useProductBuilder,
  useStorefrontStore,
  type AddProduct,
  type ProductBuilder,
} from '@foodflow/store-core';
import UiActionBar from '../../../ui/UiActionBar.vue';
import UiAlert from '../../../ui/UiAlert.vue';
import UiChoice from '../../../ui/UiChoice.vue';
import UiLayer from '../../../ui/UiLayer.vue';
import UiQuantity from '../../../ui/UiQuantity.vue';
import { toneOfCategory } from '../tone';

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

// O mesmo tom do card do produto na lista: o da categoria dele.
const tone = computed(() => {
  const categories = storefront.products?.categories ?? [];
  const index = categories.findIndex((category) =>
    category.products.some((candidate) => candidate.id === props.productId),
  );
  return toneOfCategory(Math.max(index, 0));
});
const initial = computed(() => product.value?.name.trim().charAt(0).toUpperCase() ?? '');

type Group = { name: string; minSelect: number; maxSelect: number; items: { id: string }[] };

const hintOf = (group: Group) => {
  if (group.minSelect === 0) {
    return group.maxSelect > 1 ? `Opcional, escolha até ${group.maxSelect}` : 'Opcional';
  }
  return group.maxSelect === 1 ? 'Escolha 1' : `Escolha até ${group.maxSelect}`;
};

const priceProps = (cents: number) => (cents > 0 ? { price: `+ ${formatCents(cents)}` } : {});

const chosenIds = (group: Group) =>
  group.items.map((item) => item.id).filter((id) => builder.value?.options.value.has(id));

const isFull = (group: Group) => chosenIds(group).length >= group.maxSelect;

/** O "Nenhuma opção" de um grupo opcional de escolha única: um rádio não se desmarca sozinho. */
function clear(group: Group) {
  chosenIds(group).forEach((id) => builder.value?.toggleOption(id));
}

// O motivo do botão desabilitado: a dica do primeiro grupo obrigatório sem escolha;
// sem grupo faltando, a cotação falhou por outro motivo (a variação escolhida esgotou).
const disabledReason = computed(() => {
  const missing = builder.value?.groups.value.find(
    (group) => group.minSelect > 0 && chosenIds(group).length < group.minSelect,
  );
  if (missing) return `${hintOf(missing)} em ${missing.name}`;
  return totalCents.value === null ? 'Indisponível no momento' : undefined;
});

const quantity = computed({
  get: () => builder.value?.quantity.value ?? 1,
  set: (value: number) => builder.value?.setQuantity(value),
});

async function add() {
  if ((await addProduct.value!.add()) === 'added') emit('close');
}
</script>

<template>
  <UiLayer
    :model-value="productId !== null && builder !== null && product !== undefined"
    :title="product?.name ?? ''"
    @update:model-value="!$event && emit('close')"
  >
    <template v-if="builder && product">
      <div class="photo" :style="{ background: `var(--ff-photo-${tone})` }">
        <img
          v-if="product.photoUrl"
          class="photo__img"
          :src="product.photoUrl"
          alt=""
          width="640"
          height="480"
        />
        <span v-else class="photo__initial" aria-hidden="true">{{ initial }}</span>
      </div>
      <p v-if="product.description" class="description">{{ product.description }}</p>

      <fieldset v-if="variants.length > 1" class="group">
        <legend class="group__title">Tamanho</legend>
        <ul class="group__list">
          <li v-for="variant in variants" :key="variant.id">
            <UiChoice
              type="radio"
              name="variant"
              :value="variant.id"
              :label="variant.name"
              :price="formatCents(variant.priceCents)"
              :checked="builder.variantId.value === variant.id"
              :sold-out="variant.soldOut"
              @change="builder.selectVariant(variant.id)"
            />
          </li>
        </ul>
      </fieldset>

      <fieldset v-for="group in builder.groups.value" :key="group.id" class="group">
        <legend class="group__title">{{ group.name }}</legend>
        <p class="group__hint">{{ hintOf(group) }}</p>
        <ul class="group__list">
          <template v-if="group.maxSelect === 1">
            <li v-if="group.minSelect === 0">
              <UiChoice
                type="radio"
                :name="group.id"
                label="Nenhuma opção"
                :checked="chosenIds(group).length === 0"
                @change="clear(group)"
              />
            </li>
            <li v-for="item in group.items" :key="item.id">
              <UiChoice
                type="radio"
                :name="group.id"
                :label="item.name"
                v-bind="priceProps(item.priceCents)"
                :checked="builder.options.value.has(item.id)"
                :sold-out="item.soldOut"
                @change="builder.toggleOption(item.id)"
              />
            </li>
          </template>
          <template v-else>
            <li v-for="item in group.items" :key="item.id">
              <UiChoice
                type="checkbox"
                :name="group.id"
                :label="item.name"
                v-bind="priceProps(item.priceCents)"
                :checked="builder.options.value.has(item.id)"
                :sold-out="item.soldOut"
                :limit-reached="isFull(group)"
                @change="builder.toggleOption(item.id)"
              />
            </li>
          </template>
        </ul>
      </fieldset>

      <div class="quantity">
        <span class="quantity__label">Quantidade</span>
        <UiQuantity v-model="quantity" label="Quantidade" :min="1" :max="MAX_ITEM_QUANTITY" />
      </div>
    </template>

    <template #footer>
      <UiAlert v-if="message" kind="error" class="alert">{{ message }}</UiAlert>
      <UiActionBar
        label="Adicionar"
        :count="quantity"
        :cents="totalCents ?? 0"
        :disabled="totalCents === null"
        :loading="sending"
        v-bind="disabledReason ? { disabledReason } : {}"
        @click="add"
      />
    </template>
  </UiLayer>
</template>

<style scoped>
.photo {
  display: grid;
  place-items: center;
  aspect-ratio: 4 / 3;
  width: 100%;
  overflow: hidden;
  border-radius: var(--ff-radius-lg);
}

.photo__img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.photo__initial {
  font-family: var(--ff-font-display);
  font-size: 48px;
  font-weight: 700;
  color: var(--ff-ink-2);
}

.description {
  margin: var(--ff-space-3) 0 0;
  color: var(--ff-ink-2);
  overflow-wrap: anywhere;
}

.group {
  min-width: 0;
  margin: var(--ff-space-5) 0 0;
  padding: 0;
  border: 0;
}

.group__title {
  padding: 0;
  font-size: 20px;
  font-weight: 700;
  line-height: 28px;
}

.group__hint {
  margin: 0 0 var(--ff-space-2);
  color: var(--ff-ink-2);
  font-size: 14px;
  line-height: 20px;
}

.group__list {
  display: grid;
  gap: var(--ff-space-2);
  margin: 0;
  padding: 0;
  list-style: none;
}

.quantity {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: var(--ff-space-5);
  font-weight: 700;
}

.alert {
  margin-bottom: var(--ff-space-2);
}
</style>
