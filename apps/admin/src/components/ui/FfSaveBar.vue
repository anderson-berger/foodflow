<script setup lang="ts">
// Barra presa no rodapé da tela: aparece quando há mudança (ou enquanto salva).

withDefaults(
  defineProps<{
    dirty: boolean;
    saving?: boolean;
    saveLabel?: string;
    /** Vazio: a barra mostra só os botões. */
    text?: string;
    hideDiscard?: boolean;
  }>(),
  { saveLabel: 'Salvar alterações', text: 'Alterações não salvas' },
);
defineEmits<{ save: []; discard: [] }>();
</script>

<template>
  <div v-if="dirty || saving" class="ff-savebar" role="region" aria-label="Salvar alterações">
    <span v-if="text" class="ff-savebar__text" role="status">{{ text }}</span>
    <div class="ff-savebar__actions">
      <q-btn
        class="ff-btn"
        v-if="!hideDiscard"
        label="Descartar"
        :disable="saving"
        @click="$emit('discard')"
        outline
        no-caps
      />
      <!-- Uma ação a mais, antes da principal (ex.: "Criar e cadastrar outro"). -->
      <slot name="extra" />
      <q-btn
        class="ff-btn"
        :label="saveLabel"
        :loading="saving"
        @click="$emit('save')"
        color="primary"
        unelevated
        no-caps
      />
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
  flex-wrap: wrap;
  gap: 10px;
  margin-left: auto;
}

@media (max-width: 599px) {
  .ff-savebar {
    flex-direction: column;
    align-items: stretch;
    padding: 14px;
  }

  .ff-savebar__actions {
    margin-left: 0;
  }

  .ff-savebar__actions > * {
    flex: 1 1 0;
  }
}
</style>
