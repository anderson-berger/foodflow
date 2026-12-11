<script setup lang="ts">
// O rodapé dos dois passos (spec 003, 7.1 e 7.2): aviso, composição do preço e a barra de ação.
import { computed } from 'vue';
import { formatCents, type SizedBreakdown } from '@foodflow/store-core';
import UiActionBar from '../../../ui/UiActionBar.vue';
import UiAlert from '../../../ui/UiAlert.vue';

const props = defineProps<{
  /** "Continuar" no passo 1; "Adicionar" no passo 2 ou quando não há passo 2. */
  label: string;
  /** O nome da base na composição do preço (o da grade: "Pizza"). */
  baseName: string;
  /** Só o passo 2 mostra a composição. */
  showParts: boolean;
  breakdown: SizedBreakdown | null;
  /** null enquanto o item não tem preço. */
  priceCents: number | null;
  disabled: boolean;
  disabledReason: string;
  loading?: boolean | undefined;
  /** O aviso do useAddMenuItem, quando houver. */
  message?: string | null | undefined;
}>();
defineEmits<{ action: [] }>();

const parts = computed(() => {
  if (!props.showParts || !props.breakdown) return '';
  const { baseCents, groups } = props.breakdown;
  return [{ name: props.baseName, cents: baseCents }, ...groups]
    .map((part) => `${part.name} ${formatCents(part.cents)}`)
    .join(' · ');
});
</script>

<template>
  <footer class="footer">
    <UiAlert v-if="message" kind="error" class="footer__alert">{{ message }}</UiAlert>
    <p v-if="parts" class="footer__parts">{{ parts }}</p>
    <UiActionBar
      :label="label"
      :cents="priceCents ?? 0"
      :disabled="disabled"
      :disabled-reason="disabledReason"
      :loading="loading"
      @click="$emit('action')"
    />
  </footer>
</template>

<style scoped>
.footer {
  position: fixed;
  right: 0;
  bottom: 0;
  left: 0;
  z-index: 3;
  box-sizing: border-box;
  padding: var(--ff-space-3) var(--ff-space-4);
  padding-bottom: calc(var(--ff-space-3) + env(safe-area-inset-bottom));
  border-top: 1px solid var(--ff-line);
  background: var(--ff-surface);
}

.footer__alert {
  margin-bottom: var(--ff-space-2);
}

.footer__parts {
  margin: 0 0 var(--ff-space-2);
  color: var(--ff-ink-2);
  font-size: 14px;
  line-height: 20px;
  overflow-wrap: anywhere;
}

/* No desktop, o rodapé fica no fim da coluna principal. */
@media (min-width: 1024px) {
  .footer {
    position: static;
    max-width: 480px;
    margin: var(--ff-space-6) 0 0 auto;
    padding: 0;
    border-top: 0;
    background: none;
  }
}
</style>
