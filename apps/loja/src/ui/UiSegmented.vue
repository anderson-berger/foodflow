<script setup lang="ts">
// Escolha entre poucas opções, como Entrega / Retirada (spec 003, 6.4).
import { useId } from 'vue';

const model = defineModel<string>({ required: true });
defineProps<{ options: { value: string; label: string }[]; label: string }>();
const name = useId();
</script>

<template>
  <div class="ui-segmented" role="radiogroup" :aria-label="label">
    <label v-for="option in options" :key="option.value" class="ui-segmented__option">
      <input
        v-model="model"
        class="ui-segmented__input"
        type="radio"
        :name="name"
        :value="option.value"
      />
      <span class="ui-segmented__text">{{ option.label }}</span>
    </label>
  </div>
</template>

<style scoped>
.ui-segmented {
  display: flex;
  box-sizing: border-box;
  gap: var(--ff-space-1);
  height: 48px;
  padding: var(--ff-space-1);
  border-radius: var(--ff-radius-md);
  background: var(--ff-surface-sunken);
}
.ui-segmented__option {
  position: relative;
  display: flex;
  flex: 1;
  min-width: 44px;
}
.ui-segmented__input {
  position: absolute;
  width: 1px;
  height: 1px;
  margin: -1px;
  overflow: hidden;
  clip-path: inset(50%);
  opacity: 0;
}
.ui-segmented__text {
  display: grid;
  flex: 1;
  place-items: center;
  padding: 0 var(--ff-space-3);
  border-radius: calc(var(--ff-radius-md) - 4px);
  color: var(--ff-ink);
  cursor: pointer;
  transition: background-color var(--ff-duration-state);
}
.ui-segmented__input:checked + .ui-segmented__text {
  background: var(--ff-surface);
  box-shadow: var(--ff-shadow-sm);
  font-weight: 700;
}
.ui-segmented__input:focus-visible + .ui-segmented__text {
  outline: 3px solid var(--ff-ink);
  outline-offset: 2px;
}
</style>
