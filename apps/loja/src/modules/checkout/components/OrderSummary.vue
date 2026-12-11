<script setup lang="ts">
// O resumo do pedido no checkout: itens, subtotal, taxa, total e prazo (spec 003, 7.2).
import type { CartItem } from '@foodflow/store-core';
import UiAlert from '../../../ui/UiAlert.vue';
import UiButton from '../../../ui/UiButton.vue';
import UiPrice from '../../../ui/UiPrice.vue';
import { lineDetail, lineTitle } from '../../cart/lines';

defineProps<{
  items: readonly CartItem[];
  /** A mensagem de cada item com problema, pelo id do item. */
  itemErrors: Readonly<Record<string, string>>;
  subtotalCents: number;
  /** Nulo até escolher o bairro. */
  feeCents: number | null;
  /** Desconto do cupom, em centavos; 0 sem cupom. */
  discountCents: number;
  /** O código do cupom aplicado; nulo sem cupom. */
  couponCode: string | null;
  totalCents: number;
  minutes: { min: number; max: number } | null;
}>();
defineEmits<{ remove: [id: string] }>();

/** A pizza antiga mostra só o tamanho no resumo; o item novo, o rótulo e as opções. */
const detailOf = (item: CartItem) => (item.kind === 'pizza' ? item.sizeName : lineDetail(item));
</script>

<template>
  <section class="summary" aria-labelledby="summary-title">
    <h2 id="summary-title" class="summary__title">Resumo</h2>
    <ul class="summary__list">
      <li v-for="item in items" :key="item.id" class="summary__item">
        <div class="summary__row">
          <span class="summary__name">
            <span class="summary__text">{{ lineTitle(item) }}</span>
            <small v-if="detailOf(item)" class="summary__size">{{ detailOf(item) }}</small>
          </span>
          <UiPrice :cents="item.quote.totalCents" />
        </div>
        <UiAlert v-if="itemErrors[item.id]" kind="error" class="summary__error">
          {{ itemErrors[item.id] }}
          <template #action>
            <UiButton variant="tertiary" @click="$emit('remove', item.id)">Remover</UiButton>
          </template>
        </UiAlert>
      </li>
    </ul>
    <slot />
    <dl class="summary__totals">
      <div class="summary__row">
        <dt>Subtotal</dt>
        <dd><UiPrice :cents="subtotalCents" /></dd>
      </div>
      <div class="summary__row">
        <dt>Taxa de entrega</dt>
        <dd v-if="feeCents === null">A definir</dd>
        <dd v-else-if="feeCents === 0">Grátis</dd>
        <dd v-else><UiPrice :cents="feeCents" /></dd>
      </div>
      <div v-if="discountCents > 0" class="summary__row">
        <dt>Desconto ({{ couponCode }})</dt>
        <dd>− <UiPrice :cents="discountCents" /></dd>
      </div>
      <div class="summary__row summary__total">
        <dt>Total</dt>
        <dd><UiPrice :cents="totalCents" size="lg" /></dd>
      </div>
    </dl>
    <p v-if="minutes" class="summary__eta">Prazo: {{ minutes.min }}–{{ minutes.max }} min</p>
  </section>
</template>

<style scoped>
.summary {
  box-sizing: border-box;
  padding: var(--ff-space-4);
  border: 1px solid var(--ff-line);
  border-radius: var(--ff-radius-lg);
  background: var(--ff-surface);
}

.summary__title {
  margin: 0 0 var(--ff-space-2);
  font-family: var(--ff-font-display);
  font-size: 20px;
  font-weight: 700;
  line-height: 24px;
}

.summary__list {
  margin: 0;
  padding: 0;
  list-style: none;
}

.summary__item {
  padding: var(--ff-space-3) 0;
  border-top: 1px solid var(--ff-line);
}

.summary__row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--ff-space-3);
}

.summary__name {
  display: grid;
  min-width: 0;
  overflow-wrap: anywhere;
}

.summary__text {
  font-weight: 700;
}

.summary__size {
  color: var(--ff-ink-2);
  font-size: 14px;
  line-height: 20px;
}

.summary__error {
  margin-top: var(--ff-space-2);
}

.summary__totals {
  display: grid;
  gap: var(--ff-space-2);
  margin: 0;
  padding-top: var(--ff-space-3);
  border-top: 1px solid var(--ff-line);
}

.summary__totals dt,
.summary__totals dd {
  margin: 0;
}

.summary__total {
  align-items: center;
  font-family: var(--ff-font-display);
  font-size: 20px;
  font-weight: 700;
}

.summary__eta {
  margin: var(--ff-space-3) 0 0;
  color: var(--ff-ink-2);
  font-size: 14px;
  line-height: 20px;
}

@media (min-width: 1024px) {
  .summary {
    padding: var(--ff-space-5);
  }
}
</style>
