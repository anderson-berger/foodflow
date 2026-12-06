<script setup lang="ts">
// Selo de rótulo: mais pedido, desconto, vegetariano, novo e esgotado (spec 003, 6.4).
defineProps<{ kind: 'popular' | 'discount' | 'veg' | 'new' | 'soldout' }>();
</script>

<template>
  <span class="ui-badge" :class="`ui-badge--${kind}`"><slot /></span>
</template>

<style scoped>
.ui-badge {
  display: inline-block;
  padding: 2px var(--ff-space-2);
  border-radius: var(--ff-radius-xs);
  font-size: 12px;
  font-weight: 700;
  line-height: 16px;
  text-transform: uppercase;
}
.ui-badge--popular {
  background: var(--ff-saffron);
  color: var(--ff-ink);
}
.ui-badge--discount {
  background: var(--ff-paprika);
  color: var(--ff-surface);
}
.ui-badge--veg {
  background: var(--ff-success-soft);
  color: var(--ff-success);
}
.ui-badge--new {
  background: var(--ff-info);
  color: var(--ff-surface);
}
.ui-badge--soldout {
  background: var(--ff-surface-sunken);
  color: var(--ff-ink-2);
}
</style>
