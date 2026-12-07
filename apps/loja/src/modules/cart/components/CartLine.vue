<script setup lang="ts">
// Um item da sacola: o que é, o preço, a quantidade e remover (spec 003, 6.6 e 7.1).
import { MAX_ITEM_QUANTITY, type CartItem } from '@foodflow/store-core';
import { computed } from 'vue';
import UiAlert from '../../../ui/UiAlert.vue';
import UiButton from '../../../ui/UiButton.vue';
import UiPrice from '../../../ui/UiPrice.vue';
import UiQuantity from '../../../ui/UiQuantity.vue';

const props = defineProps<{
  item: CartItem;
  /** A cotação da quantidade nova está a caminho. */
  busy: boolean;
  /** A mensagem da recotação que falhou, se houver. */
  error?: string | undefined;
}>();
const emit = defineEmits<{ quantity: [value: number]; remove: [] }>();

const summary = computed(() => props.item.quote.summary);
/** O tamanho e as opções da pizza; o resumo do produto já traz as dele. */
const detail = computed(() => {
  const { item } = props;
  if (item.kind !== 'pizza') return '';
  return [item.sizeName, ...item.quote.options.map((option) => option.name)].join(' · ');
});
</script>

<template>
  <li class="cart-line" :aria-busy="busy ? 'true' : undefined">
    <div class="cart-line__head">
      <div class="cart-line__text">
        <p class="cart-line__summary">{{ summary }}</p>
        <p v-if="detail" class="cart-line__detail">{{ detail }}</p>
      </div>
      <UiPrice :cents="item.quote.totalCents" />
    </div>
    <div class="cart-line__actions">
      <UiQuantity
        :model-value="item.input.quantity"
        :label="`Quantidade de ${summary}`"
        :max="MAX_ITEM_QUANTITY"
        :disabled="busy"
        @update:model-value="emit('quantity', $event)"
      />
      <UiButton variant="tertiary" data-remove @click="emit('remove')">Remover</UiButton>
    </div>
    <UiAlert v-if="error" kind="error" class="cart-line__error">{{ error }}</UiAlert>
  </li>
</template>

<style scoped>
.cart-line {
  display: grid;
  gap: var(--ff-space-3);
  padding: var(--ff-space-4) 0;
  border-top: 1px solid var(--ff-line);
}
.cart-line:first-child {
  border-top: 0;
  padding-top: 0;
}
.cart-line__head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--ff-space-3);
}
.cart-line__text {
  min-width: 0;
  overflow-wrap: anywhere;
}
.cart-line__summary {
  margin: 0;
  font-weight: 700;
}
.cart-line__detail {
  margin: 0;
  color: var(--ff-ink-2);
  font-size: 14px;
  font-weight: 500;
  line-height: 20px;
}
.cart-line__actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--ff-space-3);
}
</style>
