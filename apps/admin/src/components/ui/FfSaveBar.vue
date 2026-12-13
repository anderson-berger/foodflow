<script setup lang="ts">
// Salvar em dois pontos (decisão 208): o botão no cabeçalho, à direita do título, e a barra no fim
// do conteúdo, que rola com a página. Sem cabeçalho em volta, só a barra.
import { useSaveTarget } from '../save-target';

const saveTarget = useSaveTarget();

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
  <!-- O alvo só existe quando o cabeçalho o desenha; o defer espera por ele. -->
  <Teleport v-if="saveTarget" :to="`#${saveTarget}`" defer>
    <q-btn
      class="ff-savebar__save"
      :label="saveLabel"
      :loading="saving"
      :disable="!dirty && !saving"
      @click="$emit('save')"
      color="primary"
      unelevated
      no-caps
    />
  </Teleport>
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
        class="ff-savebar__save"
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
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 14px 20px;
  background: var(--ff-surface);
  border-radius: var(--ff-radius-card);
  border: 1px solid var(--ff-border);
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
/* A classe própria cobre o botão de baixo e o do cabeçalho, que sai de .ff-savebar. */
.ff-savebar__save.q-btn.bg-primary.disabled {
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
