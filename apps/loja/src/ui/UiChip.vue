<script setup lang="ts">
// Chip de filtro ou de navegação, com contador opcional (spec 003, 6.4).
withDefaults(defineProps<{ active?: boolean; count?: number; mode?: 'toggle' | 'nav' }>(), {
  mode: 'toggle',
});
const emit = defineEmits<{ click: [event: MouseEvent] }>();
</script>

<template>
  <button
    type="button"
    class="ui-chip"
    :class="{ 'ui-chip--active': active }"
    :aria-pressed="mode === 'toggle' ? (active ? 'true' : 'false') : undefined"
    :aria-current="mode === 'nav' && active ? 'true' : undefined"
    @click="emit('click', $event)"
  >
    <slot />
    <span v-if="count !== undefined" class="ui-chip__count">{{ count }}</span>
  </button>
</template>

<style scoped>
.ui-chip {
  display: inline-flex;
  align-items: center;
  gap: var(--ff-space-2);
  min-width: 44px;
  height: 44px;
  padding: 0 var(--ff-space-4);
  border: 1px solid var(--ff-line);
  border-radius: var(--ff-radius-pill);
  background: var(--ff-surface);
  color: var(--ff-ink);
  font: inherit;
  font-size: 14px;
  font-weight: 500;
  cursor: pointer;
  transition:
    background-color var(--ff-duration-state),
    transform var(--ff-duration-state);
}
.ui-chip--active {
  border-color: var(--ff-ink);
  background: var(--ff-ink);
  color: var(--ff-surface);
  font-weight: 700;
}
.ui-chip:active {
  transform: scale(0.98);
}
.ui-chip__count {
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}
@media (prefers-reduced-motion: reduce) {
  .ui-chip:active {
    transform: none;
  }
}
</style>
