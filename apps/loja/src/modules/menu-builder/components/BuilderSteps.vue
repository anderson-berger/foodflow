<script setup lang="ts">
// Veio de modules/pizza-builder/components/BuilderSteps.vue (cardápio antigo, removido na spec 013).
// Os dois passos do montador. Visual do UiSegmented, mas com papel de aba: é navegação
// entre passos, não escolha de valor (spec 003, 7.1).
import { shallowRef } from 'vue';

withDefaults(
  defineProps<{
    step: 1 | 2;
    secondDisabled: boolean;
    /** Os textos das duas abas; o montador do cardápio novo usa o nome da parte da grade. */
    labels?: [string, string];
  }>(),
  { labels: () => ['1 · Tamanho e sabores', '2 · Borda e adicionais'] },
);
const emit = defineEmits<{ select: [step: 1 | 2] }>();

const list = shallowRef<HTMLElement | null>(null);

/** Setas esquerda e direita levam o foco para a outra aba, se ela puder ser usada. */
function onKeydown(event: KeyboardEvent) {
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
  const tabs = [...(list.value?.querySelectorAll<HTMLButtonElement>('[role="tab"]') ?? [])];
  const index = tabs.indexOf(document.activeElement as HTMLButtonElement);
  if (index < 0) return;
  const next = tabs[event.key === 'ArrowRight' ? index + 1 : index - 1];
  if (next && !next.disabled) {
    event.preventDefault();
    next.focus();
  }
}
</script>

<template>
  <div ref="list" class="steps" role="tablist" aria-label="Passos" @keydown="onKeydown">
    <button
      type="button"
      role="tab"
      class="steps__tab"
      :aria-selected="step === 1"
      @click="emit('select', 1)"
    >
      {{ labels[0] }}
    </button>
    <button
      type="button"
      role="tab"
      class="steps__tab"
      :aria-selected="step === 2"
      :disabled="secondDisabled"
      @click="emit('select', 2)"
    >
      {{ labels[1] }}
    </button>
  </div>
</template>

<style scoped>
.steps {
  display: flex;
  box-sizing: border-box;
  gap: var(--ff-space-1);
  min-height: 48px;
  padding: var(--ff-space-1);
  border-radius: var(--ff-radius-md);
  background: var(--ff-surface-sunken);
}

.steps__tab {
  flex: 1 1 0;
  min-width: 44px;
  padding: var(--ff-space-1) var(--ff-space-3);
  border: 0;
  border-radius: calc(var(--ff-radius-md) - 4px);
  background: transparent;
  color: var(--ff-ink);
  font: inherit;
  line-height: 1.25;
  text-align: center;
  cursor: pointer;
}

.steps__tab[aria-selected='true'] {
  background: var(--ff-surface);
  box-shadow: var(--ff-shadow-sm);
  font-weight: 700;
}

.steps__tab:disabled {
  color: var(--ff-ink-2);
  cursor: not-allowed;
}

.steps__tab:focus-visible {
  outline: 3px solid var(--ff-ink);
  outline-offset: 2px;
}
</style>
