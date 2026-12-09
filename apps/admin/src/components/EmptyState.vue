<script setup lang="ts">
// Lista vazia que explica o próximo passo.
defineProps<{ icon: string; title: string; text?: string }>();
</script>

<template>
  <div class="empty-state">
    <q-icon :name="icon" size="40px" color="grey-6" />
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
  border: 1px solid var(--ff-border);
  border-radius: var(--ff-radius);
}

.empty-state__title {
  margin: 12px 0 0;
  font-size: 18px;
  font-weight: 700;
}

.empty-state__text {
  max-width: 440px;
  margin: 8px auto 0;
  color: var(--ff-text-secondary);
}

.empty-state__action {
  margin-top: 16px;
}
</style>
