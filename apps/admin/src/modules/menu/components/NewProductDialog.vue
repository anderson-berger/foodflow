<script setup lang="ts">
// "Novo produto" num modal sobre a lista (spec 017, decisão 192). O formulário é o ProductForm,
// com o rascunho guardado no navegador: fechar não pergunta nada. Abaixo de 1024 px ocupa a tela.
import { useQuasar } from 'quasar';
import { ref, watch } from 'vue';
import { provideSaveTarget } from '../../../components/save-target';
import type { MenuConfigState } from '../useMenuConfig';
import ProductForm from './ProductForm.vue';

defineProps<{ state: MenuConfigState; categoryId?: string | undefined }>();
const emit = defineEmits<{ created: []; closed: [] }>();
const open = defineModel<boolean>({ required: true });
const $q = useQuasar();
// Alvo do "Criar produto" de cima, no cabeçalho do modal (decisão 208).
const saveTarget = provideSaveTarget();

const form = ref<{ hasDraft: boolean; discardDraft: () => void; flush: () => void } | null>(null);
const confirmOpen = ref(false);

// Fechar guarda o que está na tela e avisa a lista, que lê o rascunho para o botão.
watch(open, (isOpen) => {
  if (isOpen) return;
  form.value?.flush();
  emit('closed');
});

function discard() {
  confirmOpen.value = false;
  form.value?.discardDraft();
}
</script>

<template>
  <q-dialog
    v-model="open"
    aria-labelledby="npd-title"
    :maximized="$q.screen.lt.md"
    transition-show="fade"
    transition-hide="fade"
  >
    <q-card class="npd">
      <header class="npd__head">
        <h2 id="npd-title" class="npd__title">Novo produto</h2>
        <q-btn
          v-if="form?.hasDraft"
          label="Descartar rascunho"
          @click="confirmOpen = true"
          flat
          no-caps
        />
        <div :id="saveTarget" class="npd__save" />
        <q-btn icon="close" aria-label="Fechar" @click="open = false" flat no-caps round />
      </header>
      <div class="npd__body" data-scroll-top>
        <ProductForm
          ref="form"
          :state="state"
          :product-id="null"
          :category-id="categoryId"
          @created="emit('created')"
        />
      </div>
    </q-card>

    <q-dialog v-model="confirmOpen">
      <q-card class="npd-confirm">
        <q-card-section>
          <h2 class="npd__title">Descartar o rascunho?</h2>
          <p class="npd-confirm__text">Os campos preenchidos serão apagados.</p>
        </q-card-section>
        <q-card-actions align="right" class="npd-confirm__actions">
          <q-btn label="Continuar editando" @click="confirmOpen = false" outline no-caps />
          <q-btn label="Descartar" @click="discard" flat no-caps color="negative" />
        </q-card-actions>
      </q-card>
    </q-dialog>
  </q-dialog>
</template>

<style scoped>
.npd {
  display: flex;
  flex-direction: column;
  width: min(1180px, 96vw);
  max-width: none !important;
  height: min(920px, calc(100vh - 48px));
  background: var(--ff-bg);
  overflow: hidden;
  border-radius: var(--ff-radius-card);
}

/* Tela cheia: o Quasar põe o cartão em 100% de largura e altura. */
.q-dialog__inner--maximized > .npd {
  width: 100%;
  height: 100%;
  border-radius: 0;
}

.npd__head {
  display: flex;
  flex: none;
  gap: 8px;
  align-items: center;
  padding: 12px 16px 12px 24px;
  background: var(--ff-surface);
  box-shadow: 0 1px 0 var(--ff-border);
}

.npd__title {
  flex: 1;
  margin: 0;
  font-size: 20px;
  font-weight: 700;
  white-space: nowrap;
}

.npd__save:empty {
  display: none;
}

.npd__head :deep(.q-btn__content) {
  white-space: nowrap;
}

.npd__body {
  flex: 1;
  min-height: 0;
  padding: 20px 24px 24px;
  /* Ancora o botão escondido do formulário (absolute) dentro da área que rola. */
  position: relative;
  overflow-y: auto;
}

/* No modal a prévia divide o cartão: menos largura que na página. */
.npd :deep(.pf-layout) {
  grid-template-columns: minmax(0, 1fr);
}

@media (min-width: 1024px) {
  .npd :deep(.pf-layout) {
    grid-template-columns: minmax(0, 1fr) 300px;
  }
}

@media (max-width: 599px) {
  .npd__head {
    padding-left: 16px;
  }

  .npd__body {
    padding: 14px 12px 20px;
  }
}

.npd-confirm {
  width: min(440px, 92vw);
  border-radius: var(--ff-radius-card);
}

.npd-confirm__text {
  margin: 8px 0 0;
  color: var(--ff-text-secondary);
}

.npd-confirm__actions {
  gap: 8px;
  padding: 8px 16px 20px;
}
</style>
