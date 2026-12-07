<script setup lang="ts">
// Rádio ou caixa de marcar em cartão, com preço, esgotado e limite (spec 003, 6.4).
import { computed } from 'vue';

const props = defineProps<{
  type: 'radio' | 'checkbox';
  name?: string;
  value?: string;
  checked?: boolean;
  label: string;
  description?: string;
  price?: string;
  soldOut?: boolean;
  limitReached?: boolean;
}>();
const emit = defineEmits<{ change: [event: Event] }>();

const blocked = computed(() => props.soldOut || (props.limitReached && !props.checked));
const note = computed(() => {
  if (props.soldOut) return 'Esgotado';
  if (props.limitReached && !props.checked) return 'Limite atingido';
  return props.price;
});
</script>

<template>
  <label
    class="ui-choice"
    :class="{
      'ui-choice--checked': checked,
      'ui-choice--blocked': blocked,
      'ui-choice--soldout': soldOut,
    }"
  >
    <input
      class="ui-choice__input"
      :type="type"
      :name="name"
      :value="value"
      :checked="checked"
      :disabled="blocked"
      @change="emit('change', $event)"
    />
    <span class="ui-choice__mark" aria-hidden="true"></span>
    <span class="ui-choice__text">
      <span class="ui-choice__label" :class="{ 'ui-choice__label--struck': soldOut }">{{
        label
      }}</span>
      <span v-if="description" class="ui-choice__description">{{ description }}</span>
    </span>
    <span
      v-if="note"
      class="ui-choice__note"
      :class="{ 'ui-choice__note--tag': soldOut || (limitReached && !checked) }"
      >{{ note }}</span
    >
  </label>
</template>

<style scoped>
.ui-choice {
  position: relative;
  display: flex;
  align-items: center;
  gap: var(--ff-space-3);
  box-sizing: border-box;
  min-height: 56px;
  padding: var(--ff-space-3) var(--ff-space-4);
  border: 1px solid var(--ff-line);
  border-radius: var(--ff-radius-md);
  background: var(--ff-surface);
  color: var(--ff-ink);
  cursor: pointer;
  transition:
    background-color var(--ff-duration-state),
    transform var(--ff-duration-state);
}
.ui-choice:active:not(.ui-choice--blocked) {
  transform: scale(0.98);
}
.ui-choice--checked {
  padding: calc(var(--ff-space-3) - 1px) calc(var(--ff-space-4) - 1px);
  border: 2px solid var(--ff-primary);
  background: var(--ff-primary-soft);
}
.ui-choice--blocked {
  cursor: not-allowed;
}
.ui-choice--soldout {
  border-color: var(--ff-line);
  background: var(--ff-surface-sunken);
}
.ui-choice:focus-within {
  outline: 3px solid var(--ff-ink);
  outline-offset: 2px;
}
.ui-choice__input {
  position: absolute;
  inset: 0;
  z-index: 1;
  width: 100%;
  height: 100%;
  margin: 0;
  opacity: 0;
  cursor: inherit;
}
.ui-choice__mark {
  flex: none;
  box-sizing: border-box;
  width: 22px;
  height: 22px;
  border: 2px solid var(--ff-field-border);
  border-radius: 50%;
  background: var(--ff-surface);
}
.ui-choice__input[type='checkbox'] + .ui-choice__mark {
  border-radius: var(--ff-radius-xs);
}
.ui-choice__input:checked + .ui-choice__mark {
  border-color: var(--ff-primary);
  background: var(--ff-primary);
  box-shadow: inset 0 0 0 3px var(--ff-surface);
}
.ui-choice__input[type='checkbox']:checked + .ui-choice__mark {
  box-shadow: inset 0 0 0 2px var(--ff-surface);
}
.ui-choice__text {
  display: grid;
  flex: 1;
  min-width: 0;
}
.ui-choice__label {
  font-weight: 700;
}
.ui-choice__label--struck {
  text-decoration: line-through;
}
.ui-choice__description {
  font-size: 14px;
  color: var(--ff-ink-2);
}
.ui-choice__note {
  flex: none;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}
.ui-choice--checked .ui-choice__note {
  color: var(--ff-primary);
}
.ui-choice__note--tag {
  font-size: 12px;
  text-transform: uppercase;
  color: var(--ff-ink-2);
}
.ui-choice--blocked .ui-choice__label,
.ui-choice--blocked .ui-choice__description {
  color: var(--ff-ink-2);
}
@media (prefers-reduced-motion: reduce) {
  .ui-choice:active:not(.ui-choice--blocked) {
    transform: none;
  }
}
</style>
