<script setup lang="ts">
// Uma seção recolhível do formulário de produto: o título, o resumo e o conteúdo (spec 015).
import { useId } from 'vue';

defineProps<{ title: string; summary: string }>();
const open = defineModel<boolean>('open', { default: false });
const id = useId();
</script>

<template>
  <div class="ps" :class="{ 'ps--open': open }">
    <button
      type="button"
      class="ps__head"
      :aria-expanded="open"
      :aria-controls="id"
      @click="open = !open"
    >
      <span class="ps__title">{{ title }}</span>
      <span v-if="!open" class="ps__summary">{{ summary }}</span>
      <q-icon class="ps__chevron" name="expand_more" size="22px" aria-hidden="true" />
    </button>
    <div v-show="open" :id="id" class="ps__body">
      <slot />
    </div>
  </div>
</template>

<style scoped>
.ps + .ps {
  border-top: 1px solid var(--ff-border);
}

.ps__head {
  display: flex;
  gap: 12px;
  align-items: center;
  width: 100%;
  min-height: 56px;
  padding: 12px 0;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.ps__head:focus-visible {
  outline: 2px solid var(--ff-primary);
  outline-offset: 2px;
  border-radius: 4px;
}

.ps__title {
  flex: 0 0 auto;
  font-size: 15px;
  font-weight: 600;
}

.ps__summary {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  color: var(--ff-text-3);
  font-size: 13px;
  text-align: right;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ps--open .ps__title {
  flex: 1 1 auto;
}

.ps__chevron {
  flex: 0 0 auto;
  color: var(--ff-text-secondary);
  transition: transform 150ms;
}

.ps--open .ps__chevron {
  transform: rotate(180deg);
}

.ps__body {
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 4px 0 20px;
}
</style>
