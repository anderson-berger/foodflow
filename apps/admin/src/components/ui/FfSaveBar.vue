<script setup lang="ts">
// Barra presa no rodapé da tela, sempre visível (decisão 194).

withDefaults(
  defineProps<{
    dirty: boolean;
    saving?: boolean;
    saveLabel?: string;
    /** Vazio: a barra mostra só os botões. */
    text?: string;
    /** Texto sem mudança. Vazio (em `text`) esconde nos dois estados. */
    cleanText?: string;
    hideDiscard?: boolean;
  }>(),
  { saveLabel: 'Salvar alterações', text: 'Alterações não salvas', cleanText: 'Tudo salvo' },
);
defineEmits<{ save: []; discard: [] }>();
</script>

<template>
  <div class="ff-savebar" role="region" aria-label="Salvar alterações">
    <span
      v-if="text"
      class="ff-savebar__text"
      :class="{ 'ff-savebar__text--clean': !dirty }"
      role="status"
      >{{ dirty ? text : cleanText }}</span
    >
    <div class="ff-savebar__actions">
      <q-btn
        v-if="!hideDiscard"
        label="Descartar"
        :disable="saving || !dirty"
        @click="$emit('discard')"
        outline
        no-caps
      />
      <!-- Uma ação a mais, antes da principal (ex.: "Criar e cadastrar outro"). -->
      <slot name="extra" />
      <q-btn
        :label="saveLabel"
        :loading="saving"
        :disable="!dirty && !saving"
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

.ff-savebar__text--clean {
  font-weight: 400;
  color: var(--ff-text-secondary);
}

/* Salvar desabilitado fica cinza: o verde é só da ação habilitada (decisão 189). */
/* O bg-primary e o text-white do Quasar usam !important. */
.ff-savebar :deep(.q-btn.bg-primary.disabled) {
  background: var(--ff-neutral-soft) !important;
  color: var(--ff-text-3) !important;
  opacity: 1 !important;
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
