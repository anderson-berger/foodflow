<script setup lang="ts">
// O estado da loja no cabeçalho, com Pausar e Retomar (spec 009d). Usa o mesmo store do Início.
import { computed } from 'vue';
import { unitStatusShort, unitStatusText } from '../modules/units/unit-status';
import { useActiveUnitStore } from '../stores/active-unit';
import { useSessionStore } from '../stores/session';

const store = useActiveUnitStore();
const session = useSessionStore();

const unit = computed(() => store.active);
const canToggle = computed(() => session.can('units.toggle_open'));
const dot = computed(() => {
  if (unit.value?.status.open) return 'success';
  return unit.value?.status.paused ? 'attention' : 'neutral';
});
</script>

<template>
  <div v-if="unit" class="store-pill-wrap">
    <!-- A partir de 1024 px: texto e botão na pílula. -->
    <div class="store-pill gt-sm">
      <span class="store-pill__dot" :class="`store-pill__dot--${dot}`" aria-hidden="true" />
      <span class="store-pill__text" data-testid="store-status">
        {{ unitStatusText(unit.status, new Date()) }}
      </span>
      <template v-if="canToggle">
        <button
          v-if="unit.status.open"
          type="button"
          class="store-pill__action"
          aria-label="Pausar a loja"
          :disabled="store.toggling"
          @click="store.setPaused(true)"
        >
          Pausar
        </button>
        <button
          v-else-if="unit.status.paused"
          type="button"
          class="store-pill__action store-pill__action--primary"
          aria-label="Retomar a loja"
          :disabled="store.toggling"
          @click="store.setPaused(false)"
        >
          Retomar
        </button>
      </template>
    </div>
    <p v-if="store.toggleError" class="store-pill__error gt-sm" role="alert">
      {{ store.toggleError }}
    </p>

    <!-- Abaixo de 1024 px: a pílula curta abre um menu. -->
    <button type="button" class="store-pill store-pill--short lt-md" aria-label="Estado da loja">
      <span class="store-pill__dot" :class="`store-pill__dot--${dot}`" aria-hidden="true" />
      <span class="store-pill__text">{{ unitStatusShort(unit.status) }}</span>
      <q-menu anchor="bottom right" self="top right" :offset="[0, 8]">
        <div class="store-pill__menu">
          <div class="store-pill__menu-state" data-testid="store-status">
            {{ unitStatusText(unit.status, new Date()) }}
          </div>
          <template v-if="canToggle">
            <button
              v-if="unit.status.open"
              v-close-popup
              type="button"
              class="store-pill__menu-action"
              aria-label="Pausar a loja"
              :disabled="store.toggling"
              @click="store.setPaused(true)"
            >
              Pausar
            </button>
            <button
              v-else-if="unit.status.paused"
              v-close-popup
              type="button"
              class="store-pill__menu-action store-pill__menu-action--primary"
              aria-label="Retomar a loja"
              :disabled="store.toggling"
              @click="store.setPaused(false)"
            >
              Retomar
            </button>
          </template>
          <p v-if="store.toggleError" class="store-pill__menu-error" role="alert">
            {{ store.toggleError }}
          </p>
        </div>
      </q-menu>
    </button>
  </div>
</template>

<style scoped>
.store-pill-wrap {
  position: relative;
  flex: none;
}

.store-pill {
  display: flex;
  gap: 8px;
  align-items: center;
  height: 40px;
  padding: 4px 4px 4px 14px;
  font: inherit;
  color: var(--ff-text);
  background: var(--ff-surface);
  border: 1px solid var(--ff-border);
  border-radius: 999px;
}

.store-pill--short {
  height: 32px;
  padding: 0 12px;
  cursor: pointer;
}

.store-pill__dot {
  flex: none;
  width: 8px;
  height: 8px;
  border-radius: 50%;
}

.store-pill__dot--success {
  background: var(--ff-success-dot);
}

.store-pill__dot--attention {
  background: var(--ff-warning-dot);
}

.store-pill__dot--neutral {
  background: var(--ff-text-3);
}

.store-pill__text {
  font-size: 13.5px;
  font-weight: 600;
  white-space: nowrap;
}

.store-pill__action {
  height: 32px;
  padding: 0 14px;
  font: inherit;
  font-size: 13px;
  font-weight: 600;
  color: var(--ff-text);
  cursor: pointer;
  background: var(--ff-neutral-soft);
  border: 0;
  border-radius: 999px;
}

.store-pill__action--primary {
  color: #fff;
  background: var(--ff-primary);
}

.store-pill__action:disabled,
.store-pill__menu-action:disabled {
  cursor: default;
  opacity: 0.6;
}

.store-pill__error {
  position: absolute;
  top: 100%;
  right: 0;
  z-index: 1;
  margin: 4px 0 0;
  font-size: 12px;
  color: var(--ff-error);
  white-space: nowrap;
}

.store-pill__menu {
  display: flex;
  flex-direction: column;
  gap: 12px;
  width: 240px;
  padding: 16px;
}

.store-pill__menu-state {
  font-size: 14px;
  font-weight: 600;
}

.store-pill__menu-action {
  width: 100%;
  height: 44px;
  font: inherit;
  font-size: 14px;
  font-weight: 600;
  color: var(--ff-text);
  cursor: pointer;
  background: var(--ff-neutral-soft);
  border: 0;
  border-radius: 999px;
}

.store-pill__menu-action--primary {
  color: #fff;
  background: var(--ff-primary);
}

.store-pill__menu-error {
  margin: 0;
  font-size: 12px;
  color: var(--ff-error);
}
</style>
