<script setup lang="ts">
// Barra presa no rodapé da tela: aparece quando há mudança (ou enquanto salva).
import FfButton from './FfButton.vue';

withDefaults(defineProps<{ dirty: boolean; saving?: boolean; saveLabel?: string }>(), {
  saveLabel: 'Salvar alterações',
});
defineEmits<{ save: []; discard: [] }>();
</script>

<template>
  <div v-if="dirty || saving" class="ff-savebar" role="region" aria-label="Salvar alterações">
    <span class="ff-savebar__text" role="status">Alterações não salvas</span>
    <div class="ff-savebar__actions">
      <FfButton variant="secondary" label="Descartar" :disable="saving" @click="$emit('discard')" />
      <FfButton :label="saveLabel" :loading="saving" @click="$emit('save')" />
    </div>
  </div>
</template>

<style scoped>
.ff-savebar {
  position: sticky;
  bottom: 0;
  z-index: 10;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 14px 20px;
  background: var(--ff-surface);
  border-radius: var(--ff-radius-card);
  box-shadow:
    0 -1px 2px rgb(20 20 40 / 4%),
    0 8px 32px rgb(20 20 40 / 14%);
}

.ff-savebar__text {
  font-size: 15px;
  font-weight: 600;
}

.ff-savebar__actions {
  display: flex;
  gap: 10px;
}

@media (max-width: 599px) {
  .ff-savebar {
    flex-direction: column;
    align-items: stretch;
    padding: 14px;
  }

  .ff-savebar__actions > * {
    flex: 1 1 0;
  }
}
</style>
