<script setup lang="ts">
// Pílula sobre o q-btn (foco, teclado e loading do Quasar). Sem confirmação: quem usa decide.
import { computed } from 'vue';

const props = withDefaults(
  defineProps<{
    variant?: 'primary' | 'secondary' | 'tonal' | 'text' | 'danger';
    compact?: boolean;
    loading?: boolean;
    disable?: boolean;
    label?: string;
    icon?: string;
    /** Só ícone: exige `ariaLabel`. */
    iconOnly?: boolean;
    ariaLabel?: string;
    type?: 'button' | 'submit' | 'reset';
  }>(),
  { variant: 'primary', type: 'button' },
);

const label = computed(() => (props.iconOnly ? undefined : props.label));
</script>

<template>
  <q-btn
    class="ff-btn"
    :class="`ff-btn--${variant}`"
    :type="type"
    :label="label"
    :icon="icon"
    :round="iconOnly"
    :dense="compact"
    :loading="loading"
    :disable="disable"
    :aria-label="ariaLabel"
    unelevated
    no-caps
  >
    <slot />
  </q-btn>
</template>

<style scoped>
.ff-btn--primary {
  background: var(--ff-primary);
  color: #fff;
}

.ff-btn--primary:hover {
  background: var(--ff-primary-hover);
}

.ff-btn--primary:active {
  background: var(--ff-primary-pressed);
}

.ff-btn--secondary {
  background: var(--ff-surface);
  color: var(--ff-text);
  box-shadow: inset 0 0 0 1.5px var(--ff-border);
}

.ff-btn--secondary:hover {
  background: var(--ff-bg);
}

.ff-btn--tonal {
  background: var(--ff-primary-soft);
  color: var(--ff-primary);
}

.ff-btn--tonal:hover {
  background: var(--ff-primary-soft-strong);
}

.ff-btn--text {
  background: transparent;
  color: var(--ff-primary);
}

.ff-btn--text:hover {
  background: var(--ff-primary-soft);
}

.ff-btn--danger {
  background: var(--ff-error-bg);
  color: var(--ff-error);
}

.ff-btn--danger:hover {
  background: var(--ff-error-dot);
  color: #fff;
}
</style>
