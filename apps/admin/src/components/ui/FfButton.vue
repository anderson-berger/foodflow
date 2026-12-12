<script setup lang="ts">
// Pílula sobre o q-btn (foco, teclado e loading do Quasar). Sem confirmação: quem usa decide.
// `collapse`: abaixo de 600 px, vira só o ícone (44 px), com o rótulo no aria-label.
import { useQuasar } from 'quasar';
import { computed } from 'vue';

const props = withDefaults(
  defineProps<{
    variant?: 'primary' | 'secondary' | 'tonal' | 'text' | 'danger';
    compact?: boolean;
    loading?: boolean;
    disable?: boolean;
    label?: string;
    icon?: string;
    /** Ícone depois do rótulo (ex.: seta de "Revisar"). */
    iconRight?: string;
    /** Só ícone: exige `ariaLabel`. */
    iconOnly?: boolean;
    ariaLabel?: string;
    /** No celular, só o ícone; o `label` vira o aria-label. */
    collapse?: boolean;
    type?: 'button' | 'submit' | 'reset';
  }>(),
  { variant: 'primary', type: 'button' },
);

const $q = useQuasar();
const collapsed = computed(() => props.collapse && $q.screen.lt.sm);
const iconOnly = computed(() => props.iconOnly || collapsed.value);
const label = computed(() => (iconOnly.value ? undefined : props.label));
const ariaLabel = computed(() => props.ariaLabel ?? (collapsed.value ? props.label : undefined));
</script>

<template>
  <q-btn
    class="ff-btn"
    :class="[`ff-btn--${variant}`, { 'ff-btn--collapsed': collapsed }]"
    :type="type"
    :label="label"
    :icon="icon"
    :icon-right="iconRight"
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
/* Só o ícone, no celular: alvo de toque de 44 px. */
.ff-btn--collapsed {
  width: 44px;
  height: 44px;
}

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
  background: var(--ff-neutral-soft);
  color: var(--ff-text);
}

.ff-btn--tonal:hover {
  background: var(--ff-neutral-soft-strong);
}

.ff-btn--text {
  background: transparent;
  color: var(--ff-text-secondary);
}

.ff-btn--text:hover {
  background: var(--ff-neutral-soft);
  color: var(--ff-text);
}

/* Só ícone: cinza mais claro; o rótulo vai no aria-label. */
.ff-btn--text.q-btn--round {
  color: var(--ff-text-3);
}

.ff-btn--text.q-btn--round:hover {
  color: var(--ff-text);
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
