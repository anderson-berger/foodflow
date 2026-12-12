<script setup lang="ts">
// Cabeçalho padrão: título, uma frase do que a tela faz e ações à direita.
defineProps<{ title: string; description?: string }>();
</script>

<template>
  <header class="page-header">
    <div class="page-header__text">
      <h1 class="page-header__title">{{ title }}</h1>
      <p v-if="description" class="page-header__description">{{ description }}</p>
    </div>
    <div v-if="$slots.actions" class="page-header__actions"><slot name="actions" /></div>
  </header>
</template>

<style scoped>
.page-header {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 24px;
}

.page-header__text {
  flex: 1 1 280px;
  min-width: 0;
}

.page-header__title {
  margin: 0;
  font-family: var(--ff-font-display);
  font-size: 28px;
  font-weight: 700;
  line-height: 1.2;
}

.page-header__description {
  margin: 6px 0 0;
  color: var(--ff-text-3);
  font-size: 14px;
}

.page-header__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

@media (max-width: 599px) {
  .page-header__title {
    font-size: 24px;
  }
}
</style>
