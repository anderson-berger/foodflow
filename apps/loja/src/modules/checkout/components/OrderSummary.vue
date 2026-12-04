<script setup lang="ts">
// O resumo do pedido no checkout: itens, subtotal, taxa, total e prazo (spec 006, 10.2).
import { formatCents, type CartItem } from '@foodflow/store-core';

defineProps<{
  items: readonly CartItem[];
  /** A mensagem de cada item com problema, pelo id do item. */
  itemErrors: Readonly<Record<string, string>>;
  subtotalCents: number;
  /** Nulo até escolher o bairro. */
  feeCents: number | null;
  totalCents: number;
  minutes: { min: number; max: number } | null;
}>();
defineEmits<{ remove: [id: string] }>();
</script>

<template>
  <section class="summary" aria-labelledby="summary-title">
    <h2 id="summary-title" class="summary__title">Resumo</h2>
    <ul class="summary__list">
      <li v-for="item in items" :key="item.id" class="summary__item">
        <div class="summary__row">
          <span class="summary__name">
            {{ item.quote.summary }}
            <small v-if="item.kind === 'pizza'" class="summary__size">{{ item.sizeName }}</small>
          </span>
          <span>{{ formatCents(item.quote.totalCents) }}</span>
        </div>
        <div v-if="itemErrors[item.id]" class="summary__error" role="alert">
          <span>{{ itemErrors[item.id] }}</span>
          <q-btn
            flat
            dense
            no-caps
            color="primary"
            label="Remover"
            @click="$emit('remove', item.id)"
          />
        </div>
      </li>
    </ul>
    <dl class="summary__totals">
      <div class="summary__row">
        <dt>Subtotal</dt>
        <dd>{{ formatCents(subtotalCents) }}</dd>
      </div>
      <div class="summary__row">
        <dt>Taxa de entrega</dt>
        <dd>
          {{ feeCents === null ? 'A definir' : feeCents === 0 ? 'Grátis' : formatCents(feeCents) }}
        </dd>
      </div>
      <div class="summary__row summary__total">
        <dt>Total</dt>
        <dd>{{ formatCents(totalCents) }}</dd>
      </div>
    </dl>
    <p v-if="minutes" class="summary__eta">Prazo: {{ minutes.min }}–{{ minutes.max }} min</p>
  </section>
</template>

<style scoped>
.summary__title {
  margin: 0 0 8px;
  font-size: 1.15rem;
  font-weight: 700;
}

.summary__list {
  margin: 0;
  padding: 0;
  list-style: none;
}

.summary__item {
  padding: 8px 0;
  border-top: 1px solid var(--ff-color-border);
}

.summary__row {
  display: flex;
  justify-content: space-between;
  gap: 12px;
}

.summary__name {
  min-width: 0;
  overflow-wrap: anywhere;
}

.summary__size {
  display: block;
  color: var(--ff-color-text-muted);
}

.summary__error {
  display: flex;
  align-items: center;
  justify-content: space-between;
  color: var(--ff-color-soldout-text);
}

.summary__totals {
  margin: 8px 0 0;
  padding-top: 8px;
  border-top: 1px solid var(--ff-color-border);
}

.summary__totals dt,
.summary__totals dd {
  margin: 0;
}

.summary__total {
  font-weight: 700;
}

.summary__eta {
  margin: 8px 0 0;
  color: var(--ff-color-text-muted);
}
</style>
