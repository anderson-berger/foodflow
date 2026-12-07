<script setup lang="ts">
// Preço com "a partir de" e preço antigo riscado (spec 003, 6.4).
import { formatCents } from '@foodflow/store-core';

withDefaults(
  defineProps<{ cents: number; from?: boolean; oldCents?: number; size?: 'md' | 'lg' }>(),
  { size: 'md' },
);
</script>

<template>
  <span class="ui-price" :class="`ui-price--${size}`">
    <!-- O espaço fica no DOM: o Vue descartaria o que vem de uma quebra de linha. -->
    <span v-if="from" class="ui-price__from">a partir de{{ ' ' }}</span>
    <template v-if="oldCents !== undefined">
      <span class="sr-only">de {{ formatCents(oldCents) }} por</span>
      <s class="ui-price__old" aria-hidden="true">{{ formatCents(oldCents) }}</s>
    </template>
    <span class="ui-price__value" :class="{ 'ui-price__value--sale': oldCents !== undefined }">{{
      formatCents(cents)
    }}</span>
  </span>
</template>

<style scoped>
.ui-price {
  display: inline-flex;
  align-items: baseline;
  gap: var(--ff-space-2);
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}
.ui-price--md {
  font-size: 16px;
}
.ui-price--lg {
  font-size: 24px;
}
.ui-price__from {
  font-size: 12px;
  font-weight: 400;
  color: var(--ff-ink-2);
  white-space: nowrap;
}
.ui-price__old {
  font-size: 0.875em;
  font-weight: 400;
  color: var(--ff-ink-2);
}
.ui-price__value--sale {
  color: var(--ff-paprika);
}
.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  margin: -1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}
</style>
