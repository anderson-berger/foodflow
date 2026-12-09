<script setup lang="ts">
// Linha com título, ajuda e a chave à direita.
defineProps<{ title: string; help?: string; disable?: boolean }>();
const model = defineModel<boolean>({ required: true });
</script>

<template>
  <div class="ff-switch">
    <div class="ff-switch__text">
      <div class="ff-switch__title">{{ title }}</div>
      <div v-if="help" class="ff-switch__help">{{ help }}</div>
    </div>
    <q-toggle v-model="model" color="primary" :disable="disable" :aria-label="title" />
  </div>
</template>

<style scoped>
.ff-switch {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}

.ff-switch__text {
  min-width: 0;
}

.ff-switch__title {
  font-size: 15px;
  font-weight: 600;
}

.ff-switch__help {
  margin-top: 2px;
  font-size: 13px;
  line-height: 1.45;
  color: var(--ff-text-3);
}
</style>
