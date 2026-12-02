<script setup lang="ts">
// O rodapé dos dois passos (spec 001, 001c, item 5). Precisa estar num q-layout.
import { computed } from 'vue';
import { formatCents } from '@foodflow/store-core';
import type { Breakdown } from '../usePizzaBuilder';

const props = defineProps<{
  breakdown: Breakdown | null;
  /** null enquanto a pizza não tem preço. */
  priceCents: number | null;
  label: string;
  disabled: boolean;
  loading?: boolean;
}>();
defineEmits<{ action: [] }>();

const parts = computed(() => {
  if (!props.breakdown) return '';
  const { pizzaCents, groups } = props.breakdown;
  return [{ name: 'Pizza', cents: pizzaCents }, ...groups]
    .map((part) => `${part.name} ${formatCents(part.cents)}`)
    .join(' · ');
});
</script>

<template>
  <q-footer class="footer">
    <div class="footer__content">
      <!-- O aviso acima do preço. -->
      <slot />
      <p v-if="parts" class="footer__parts">{{ parts }}</p>
      <q-btn
        class="full-width"
        unelevated
        no-caps
        color="primary"
        size="lg"
        :disable="disabled || loading"
        :loading="loading"
        @click="$emit('action')"
      >
        <span>{{ label }}</span>
        {{ ' ' }}
        <span v-if="priceCents !== null" class="q-ml-sm">{{ formatCents(priceCents) }}</span>
      </q-btn>
    </div>
  </q-footer>
</template>

<style scoped>
.footer {
  padding: 12px 16px;
  border-top: 1px solid var(--ff-color-border);
  background: var(--ff-color-surface);
  color: var(--ff-color-text);
}

.footer__content {
  max-width: 608px;
  margin: 0 auto;
}

.footer__parts {
  margin: 0 0 8px;
  color: var(--ff-color-text-muted);
  overflow-wrap: anywhere;
}
</style>
