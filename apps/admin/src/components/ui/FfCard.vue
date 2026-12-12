<script setup lang="ts">
// Cartão de seção: um assunto por cartão (spec 009b, kit; decisão 189).
// `aside`: o título e a frase ficam ao lado do cartão (tela de configuração).
defineProps<{ title?: string; description?: string; flush?: boolean; aside?: boolean }>();
</script>

<template>
  <section v-if="aside" class="ff-card-aside">
    <header class="ff-card-aside__text">
      <h2 v-if="title" class="ff-card-aside__title">{{ title }}</h2>
      <p v-if="description" class="ff-card-aside__description">{{ description }}</p>
      <div v-if="$slots.actions" class="ff-card-aside__actions"><slot name="actions" /></div>
    </header>
    <div class="ff-card ff-card--aside"><slot /></div>
  </section>
  <section v-else class="ff-card" :class="{ 'ff-card--flush': flush }">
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
  margin-bottom: 20px;
  padding: 24px;
  background: var(--ff-surface);
  border: 1px solid var(--ff-border);
  border-radius: var(--ff-radius-card);
}

.ff-card--flush {
  padding-inline: 0;
}

.ff-card--flush .ff-card__header {
  padding-inline: 24px;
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
  font-size: 18px;
  font-weight: 700;
  line-height: 1.25;
}

.ff-card__description {
  margin: 6px 0 0;
  color: var(--ff-text-3);
  font-size: 13.5px;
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

/* Com `aside`: o cartão não leva o próprio título, só o conteúdo. */
.ff-card--aside {
  gap: 16px;
  margin-bottom: 0;
}

.ff-card-aside {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin-bottom: 24px;
}

.ff-card-aside__title {
  margin: 0;
  font-size: 17px;
  font-weight: 700;
  line-height: 1.25;
}

.ff-card-aside__description {
  margin: 6px 0 0;
  color: var(--ff-text-3);
  font-size: 13.5px;
  line-height: 1.45;
}

.ff-card-aside__actions {
  margin-top: 12px;
}

@container ff-page (min-width: 880px) {
  .ff-card-aside {
    display: grid;
    grid-template-columns: 280px minmax(0, 1fr);
    gap: 32px;
    margin-bottom: 0;
  }

  .ff-card-aside + .ff-card-aside {
    padding-top: 28px;
    margin-top: 28px;
    border-top: 1px solid var(--ff-border);
  }
}

@media (max-width: 599px) {
  .ff-card {
    padding: 16px;
    gap: 16px;
  }

  .ff-card--flush {
    padding-inline: 0;
  }

  .ff-card--flush .ff-card__header {
    padding-inline: 16px;
  }
}
</style>
