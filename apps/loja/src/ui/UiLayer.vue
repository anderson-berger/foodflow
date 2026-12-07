<script setup lang="ts">
// Camada: bottom sheet no celular, modal ou drawer no desktop, sobre o QDialog (spec 003, 6.4 e 8).
import { symRoundedClose } from '@quasar/extras/material-symbols-rounded';
import { QDialog, useQuasar } from 'quasar';
import { computed, onBeforeUnmount, shallowRef, useId, watch } from 'vue';
import UiIconButton from './UiIconButton.vue';
import { pushLayerEntry } from './layerHistory';

const props = withDefaults(
  defineProps<{ modelValue: boolean; title: string; variant?: 'modal' | 'drawer' }>(),
  { variant: 'modal' },
);
const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>();

const CLOSE_DISTANCE = 96;
const $q = useQuasar();
const titleId = useId();
const sheet = computed(() => $q.screen.lt.md);
const kind = computed(() => (sheet.value ? 'sheet' : props.variant));
const position = computed(() =>
  sheet.value ? 'bottom' : props.variant === 'drawer' ? 'right' : 'standard',
);

function close() {
  emit('update:modelValue', false);
}

// O voltar do navegador: uma entrada de histórico enquanto a camada está aberta.
let release: (() => void) | undefined;
function releaseEntry() {
  const undo = release;
  release = undefined;
  undo?.();
}
watch(
  () => props.modelValue,
  (open) => {
    if (open && !release) release = pushLayerEntry(close);
    if (!open) releaseEntry();
  },
  { immediate: true },
);
onBeforeUnmount(releaseEntry);

// Arrastar a alça para baixo fecha a sheet.
const dragY = shallowRef(0);
const dragging = shallowRef(false);
let startY = 0;
function onGripDown(event: PointerEvent) {
  startY = event.clientY;
  dragging.value = true;
  (event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId);
}
function onGripMove(event: PointerEvent) {
  if (!dragging.value) return;
  dragY.value = Math.max(0, event.clientY - startY);
}
function onGripUp() {
  if (!dragging.value) return;
  dragging.value = false;
  const passed = dragY.value > CLOSE_DISTANCE;
  dragY.value = 0;
  if (passed) close();
}
</script>

<template>
  <QDialog
    class="ui-layer-dialog"
    :model-value="modelValue"
    :position="position"
    :full-width="sheet"
    :full-height="kind === 'drawer'"
    :aria-labelledby="titleId"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <div
      class="ui-layer"
      :class="[`ui-layer--${kind}`, { 'ui-layer--dragging': dragging }]"
      :style="dragY ? { transform: `translateY(${dragY}px)` } : undefined"
    >
      <div
        v-if="sheet"
        class="ui-layer__grip"
        data-grip
        @pointerdown="onGripDown"
        @pointermove="onGripMove"
        @pointerup="onGripUp"
        @pointercancel="onGripUp"
      >
        <span class="ui-layer__grip-bar"></span>
      </div>
      <header class="ui-layer__head">
        <h2 :id="titleId" class="ui-layer__title">{{ title }}</h2>
        <UiIconButton :icon="symRoundedClose" label="Fechar" @click="close" />
      </header>
      <div class="ui-layer__body"><slot /></div>
      <footer v-if="$slots.footer" class="ui-layer__footer"><slot name="footer" /></footer>
    </div>
  </QDialog>
</template>

<style scoped>
.ui-layer {
  display: flex;
  flex-direction: column;
  background: var(--ff-surface);
  color: var(--ff-ink);
  font-family: var(--ff-font-body);
  box-shadow: var(--ff-shadow-lg);
}
.ui-layer--sheet {
  width: 100%;
  max-height: 90vh;
  border-radius: var(--ff-radius-xl) var(--ff-radius-xl) 0 0;
  transition: transform var(--ff-duration-layer);
}
.ui-layer--sheet.ui-layer--dragging {
  transition: none;
}
.ui-layer--modal {
  width: min(560px, calc(100vw - 32px));
  max-height: calc(100vh - 64px);
  border-radius: var(--ff-radius-lg);
}
.ui-layer--drawer {
  width: min(400px, 100vw);
  height: 100vh;
  border-radius: 0;
}
.ui-layer__grip {
  display: grid;
  flex: none;
  place-items: center;
  height: 44px;
  margin-bottom: -16px;
  cursor: grab;
  touch-action: none;
}
.ui-layer__grip-bar {
  width: 36px;
  height: 4px;
  border-radius: var(--ff-radius-pill);
  background: var(--ff-line);
}
.ui-layer__head {
  display: flex;
  flex: none;
  align-items: center;
  justify-content: space-between;
  gap: var(--ff-space-3);
  padding: var(--ff-space-3) var(--ff-space-4);
}
.ui-layer__title {
  margin: 0;
  font-family: var(--ff-font-display);
  /* H2 do Balcão (spec, 6.1): sem o peso, vale o 300 do Quasar. */
  font-size: 24px;
  font-weight: 700;
  line-height: 28px;
}
.ui-layer__body {
  flex: 1;
  min-height: 0;
  padding: 0 var(--ff-space-4) var(--ff-space-4);
  overflow-y: auto;
}
.ui-layer__footer {
  flex: none;
  padding: var(--ff-space-3) var(--ff-space-4);
  border-top: 1px solid var(--ff-line);
  background: var(--ff-surface);
}
@media (prefers-reduced-motion: reduce) {
  .ui-layer--sheet {
    transition: none;
  }
}
</style>

<style>
/* O QDialog põe 24 px de respiro em volta; a camada encosta nas bordas da tela. */
.ui-layer-dialog .q-dialog__inner--bottom,
.ui-layer-dialog .q-dialog__inner--right {
  padding: 0;
}
</style>
