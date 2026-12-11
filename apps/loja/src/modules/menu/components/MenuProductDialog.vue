<script setup lang="ts">
// A página do produto (spec 013, seção 9): produto de grade sem divisão (tamanho no lugar da
// variação, useSizedBuilder com uma parte só), produto sem grade e combo (useVariantBuilder).
import type { PublicMenu } from '@foodflow/contracts';
import { computed, effectScope, onScopeDispose, shallowRef, watch, type EffectScope } from 'vue';
import {
  MAX_ITEM_QUANTITY,
  formatCents,
  productOf,
  useAddMenuItem,
  useSizedBuilder,
  useVariantBuilder,
  type AddMenuItem,
  type MenuGroup,
  type SizedBuilder,
  type VariantBuilder,
} from '@foodflow/store-core';
import UiActionBar from '../../../ui/UiActionBar.vue';
import UiAlert from '../../../ui/UiAlert.vue';
import UiChoice from '../../../ui/UiChoice.vue';
import UiLayer from '../../../ui/UiLayer.vue';
import UiQuantity from '../../../ui/UiQuantity.vue';
import { toneOfCategory } from '../../products/tone';
import MenuOptionGroup from './MenuOptionGroup.vue';

const props = defineProps<{ menu: PublicMenu; productId: string | null }>();
const emit = defineEmits<{ close: [] }>();

type Active =
  | { kind: 'sized'; builder: SizedBuilder; adder: AddMenuItem }
  | { kind: 'variant'; builder: VariantBuilder; adder: AddMenuItem };

const active = shallowRef<Active | null>(null);
// O estado nasce num escopo próprio, parado ao fechar.
let scope: EffectScope | null = null;
function stop() {
  scope?.stop();
  scope = null;
  active.value = null;
}
onScopeDispose(stop);

watch(
  () => props.productId,
  (id) => {
    stop();
    if (id === null || !productOf(props.menu, id)) return;
    const { grid } = productOf(props.menu, id)!;
    scope = effectScope();
    scope.run(() => {
      // O menu recarregado chega pelo mesmo ref: o builder enxerga a versão nova.
      const menu = computed(() => props.menu);
      if (grid) {
        const builder = useSizedBuilder(menu, id);
        active.value = { kind: 'sized', builder, adder: useAddMenuItem(builder) };
      } else {
        const builder = useVariantBuilder(menu, id);
        active.value = { kind: 'variant', builder, adder: useAddMenuItem(builder) };
      }
    });
  },
  { immediate: true },
);

const found = computed(() =>
  props.productId ? productOf(props.menu, props.productId) : undefined,
);
const product = computed(() => found.value?.product);
const sending = computed(() => active.value?.adder.status.value === 'sending');
const message = computed(() => active.value?.adder.message.value);

const groups = computed<MenuGroup[]>(() => active.value?.builder.groups.value ?? []);
const chosen = computed<ReadonlySet<string>>(() => {
  const current = active.value;
  if (!current) return new Set();
  return current.kind === 'sized'
    ? new Set(current.builder.options.value.keys())
    : current.builder.options.value;
});

const totalCents = computed(() => {
  const result = active.value?.builder.result.value;
  return result?.ok ? result.quote.totalCents : null;
});

// O mesmo tom do card do produto na lista: o da categoria dele.
const tone = computed(() => {
  if (found.value?.grid) return 'pizza';
  const index = props.menu.categories.findIndex((category) =>
    category.products.some((candidate) => candidate.id === props.productId),
  );
  return toneOfCategory(Math.max(index, 0));
});
const initial = computed(() => product.value?.name.trim().charAt(0).toUpperCase() ?? '');

/** O acréscimo da opção na escolha atual: por tamanho no produto de grade, fixo no outro. */
function priceOf(group: MenuGroup, item: MenuGroup['items'][number]): number {
  const current = active.value;
  if (current?.kind === 'sized') {
    return (
      item.prices.find((price) => price.sizeId === current.builder.sizeId.value)?.priceCents ?? 0
    );
  }
  return item.priceCents ?? 0;
}

function toggle(itemId: string) {
  active.value?.builder.toggleOption(itemId);
}

const hintOf = (group: MenuGroup) => {
  if (group.minSelect === 0) {
    return group.maxSelect > 1 ? `Opcional, escolha até ${group.maxSelect}` : 'Opcional';
  }
  return group.maxSelect === 1 ? 'Escolha 1' : `Escolha até ${group.maxSelect}`;
};

// O motivo do botão desabilitado: a dica do primeiro grupo obrigatório sem escolha;
// sem grupo faltando, a cotação falhou por outro motivo (a variação escolhida esgotou).
const disabledReason = computed(() => {
  const missing = groups.value.find(
    (group) =>
      group.minSelect > 0 &&
      group.items.filter((item) => chosen.value.has(item.id)).length < group.minSelect,
  );
  if (missing) return `${hintOf(missing)} em ${missing.name}`;
  return totalCents.value === null ? 'Indisponível no momento' : undefined;
});

const variants = computed(() =>
  active.value?.kind === 'variant' ? (product.value?.variants ?? []) : [],
);

const quantity = computed({
  get: () => (active.value?.kind === 'variant' ? active.value.builder.quantity.value : 1),
  set: (value: number) => {
    if (active.value?.kind === 'variant') active.value.builder.setQuantity(value);
  },
});

/** O contador só existe no produto sem grade; o motivo, só com o botão desabilitado. */
const barProps = computed(() => ({
  ...(active.value?.kind === 'variant' ? { count: quantity.value } : {}),
  ...(disabledReason.value ? { disabledReason: disabledReason.value } : {}),
}));

async function add() {
  if ((await active.value!.adder.add()) === 'added') emit('close');
}
</script>

<template>
  <UiLayer
    :model-value="productId !== null && active !== null && product !== undefined"
    :title="product?.name ?? ''"
    @update:model-value="!$event && emit('close')"
  >
    <template v-if="active && product">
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

      <fieldset v-if="active.kind === 'sized'" class="group">
        <legend class="group__title">Tamanho</legend>
        <ul class="group__list">
          <li v-for="size in active.builder.sizes.value" :key="size.id">
            <UiChoice
              type="radio"
              name="size"
              :value="size.id"
              :label="size.name"
              :price="
                formatCents(
                  product.prices.find((price) => price.sizeId === size.id)?.priceCents ?? 0,
                )
              "
              :checked="active.builder.sizeId.value === size.id"
              @change="active.builder.requestSize(size.id)"
            />
          </li>
        </ul>
      </fieldset>

      <fieldset v-else-if="variants.length > 1" class="group">
        <legend class="group__title">Variação</legend>
        <ul class="group__list">
          <li v-for="variant in variants" :key="variant.id">
            <UiChoice
              type="radio"
              name="variant"
              :value="variant.id"
              :label="variant.name"
              :price="formatCents(variant.priceCents)"
              :checked="active.builder.variantId.value === variant.id"
              :sold-out="variant.soldOut"
              @change="active.builder.selectVariant(variant.id)"
            />
          </li>
        </ul>
      </fieldset>

      <MenuOptionGroup
        v-for="group in groups"
        :key="group.id"
        :group="group"
        :chosen="chosen"
        :price-of="(item) => priceOf(group, item)"
        @toggle="toggle"
      />

      <div v-if="active.kind === 'variant'" class="quantity">
        <span class="quantity__label">Quantidade</span>
        <UiQuantity v-model="quantity" label="Quantidade" :min="1" :max="MAX_ITEM_QUANTITY" />
      </div>
    </template>

    <template #footer>
      <UiAlert v-if="message" kind="error" class="alert">{{ message }}</UiAlert>
      <UiActionBar
        label="Adicionar"
        :cents="totalCents ?? 0"
        :disabled="totalCents === null"
        :loading="sending"
        v-bind="barProps"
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
