<script setup lang="ts">
// Estado vazio: ícone, título, texto e uma ação (spec 003, 6.4).
import { QIcon } from 'quasar';

withDefaults(defineProps<{ icon: string; title: string; text?: string; level?: 1 | 2 | 3 }>(), {
  level: 3,
});
</script>

<template>
  <div class="ui-empty">
    <QIcon :name="icon" size="32px" aria-hidden="true" />
    <component :is="`h${level}`" class="ui-empty__title">{{ title }}</component>
    <p v-if="text" class="ui-empty__text">{{ text }}</p>
    <div v-if="$slots.action" class="ui-empty__action"><slot name="action" /></div>
  </div>
</template>

<style scoped>
.ui-empty {
  display: grid;
  justify-items: center;
  gap: var(--ff-space-2);
  padding: var(--ff-space-6);
  border: 1px dashed var(--ff-line);
  border-radius: var(--ff-radius-lg);
  color: var(--ff-ink);
  text-align: center;
}
.ui-empty__title {
  margin: 0;
  font-size: 18px;
  font-weight: 700;
}
.ui-empty__text {
  margin: 0;
  font-size: 14px;
  color: var(--ff-ink-2);
}
.ui-empty__action {
  margin-top: var(--ff-space-2);
}
</style>
