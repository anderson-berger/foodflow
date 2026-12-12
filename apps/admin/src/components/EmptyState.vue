<script setup lang="ts">
// Lista vazia que explica o próximo passo.
defineProps<{ icon: string; title: string; text?: string }>();
</script>

<template>
  <div class="empty-state">
    <span class="empty-state__icon"><q-icon :name="icon" size="32px" /></span>
    <h2 class="empty-state__title">{{ title }}</h2>
    <p v-if="text" class="empty-state__text">{{ text }}</p>
    <div v-if="$slots.default" class="empty-state__action"><slot /></div>
  </div>
</template>

<style scoped>
.empty-state {
  padding: 40px 24px;
  text-align: center;
  background: var(--ff-surface);
  border-radius: var(--ff-radius-card);
  border: 1px solid var(--ff-border);
}

.empty-state__icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 64px;
  height: 64px;
  color: var(--ff-text-3);
  background: var(--ff-neutral-soft);
  border-radius: var(--ff-radius-option);
}

.empty-state__title {
  margin: 12px 0 0;
  font-family: var(--ff-font-display);
  font-size: 20px;
  font-weight: 700;
}

.empty-state__text {
  max-width: 440px;
  margin: 8px auto 0;
  color: var(--ff-text-3);
}

.empty-state__action {
  margin-top: 16px;
}
</style>
