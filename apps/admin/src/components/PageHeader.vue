<script setup lang="ts">
// Cabeçalho padrão: título, uma frase do que a tela faz e ações à direita.
import { useSaveTarget } from './save-target';

defineProps<{ title: string; description?: string }>();
// O FfSaveBar leva o "Salvar" de cima para este alvo (decisão 208).
const saveTarget = useSaveTarget();
</script>

<template>
  <header class="page-header">
    <div class="page-header__text">
      <h1 class="page-header__title">{{ title }}</h1>
      <p v-if="description" class="page-header__description">{{ description }}</p>
    </div>
    <div v-if="$slots.actions || saveTarget" class="page-header__actions">
      <div v-if="saveTarget" :id="saveTarget" class="page-header__save" />
      <slot name="actions" />
    </div>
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

/* Vazio quando a tela não tem salvar: não ocupa espaço nem gap. */
.page-header__save:empty {
  display: none;
}

@media (max-width: 599px) {
  .page-header__actions {
    flex: 1 1 100%;
  }

  /* No celular, o Salvar de cima ocupa a linha das ações. */
  .page-header__save:not(:empty) {
    flex: 1 1 100%;
  }

  .page-header__save :deep(.q-btn) {
    width: 100%;
  }

  .page-header__title {
    font-size: 24px;
  }
}
</style>
