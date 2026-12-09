<script setup lang="ts">
// Cartão de seção: um assunto por cartão (spec 009b, kit).
defineProps<{ title?: string; description?: string; flush?: boolean }>();
</script>

<template>
  <section class="ff-card" :class="{ 'ff-card--flush': flush }">
    <header v-if="title || $slots.actions" class="ff-card__header">
      <div class="ff-card__text">
        <h2 v-if="title" class="ff-card__title">{{ title }}</h2>
        <p v-if="description" class="ff-card__description">{{ description }}</p>
      </div>
      <div v-if="$slots.actions" class="ff-card__actions"><slot name="actions" /></div>
    </header>
    <div class="ff-card__body"><slot /></div>
  </section>
</template>

<style scoped>
.ff-card {
  display: flex;
  flex-direction: column;
  gap: 20px;
  margin-bottom: 24px;
  padding: 28px;
  background: var(--ff-surface);
  border-radius: var(--ff-radius-card);
  box-shadow: var(--ff-shadow-card);
}

.ff-card--flush {
  padding-inline: 0;
}

.ff-card--flush .ff-card__header {
  padding-inline: 28px;
}

.ff-card__header {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.ff-card__text {
  flex: 1 1 240px;
  min-width: 0;
}

.ff-card__title {
  margin: 0;
  font-size: 20px;
  font-weight: 700;
  line-height: 1.25;
}

.ff-card__description {
  margin: 6px 0 0;
  color: var(--ff-text-3);
  font-size: 13px;
  line-height: 1.45;
}

.ff-card__body {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.ff-card--flush .ff-card__body {
  gap: 0;
}

@media (max-width: 599px) {
  .ff-card {
    padding: 18px;
    gap: 16px;
  }

  .ff-card--flush {
    padding-inline: 0;
  }

  .ff-card--flush .ff-card__header {
    padding-inline: 18px;
  }
}
</style>
