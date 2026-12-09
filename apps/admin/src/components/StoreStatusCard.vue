<script setup lang="ts">
// O estado da loja no rodapé do menu, com Pausar e Retomar (spec 009b). Usa o mesmo store do Início.
import { computed } from 'vue';
import { unitStatusText } from '../modules/units/unit-status';
import { useActiveUnitStore } from '../stores/active-unit';
import { useSessionStore } from '../stores/session';
import FfButton from './ui/FfButton.vue';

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
  <div v-if="unit" class="store-status">
    <div class="store-status__row">
      <span class="store-status__dot" :class="`store-status__dot--${dot}`" aria-hidden="true" />
      <div class="store-status__text">
        <div class="store-status__name">{{ unit.name }}</div>
        <div class="store-status__state" data-testid="store-status">
          {{ unitStatusText(unit.status, new Date()) }}
        </div>
      </div>
    </div>
    <template v-if="canToggle">
      <FfButton
        v-if="unit.status.open"
        variant="secondary"
        compact
        label="Pausar a loja"
        :disable="store.toggling"
        @click="store.setPaused(true)"
      />
      <FfButton
        v-else-if="unit.status.paused"
        variant="primary"
        compact
        label="Retomar a loja"
        :disable="store.toggling"
        @click="store.setPaused(false)"
      />
    </template>
    <p v-if="store.toggleError" class="store-status__error" role="alert">
      {{ store.toggleError }}
    </p>
  </div>
</template>

<style scoped>
.store-status {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin: 0 12px 8px;
  padding: 14px;
  background: var(--ff-bg);
  border-radius: var(--ff-radius-option);
}

.store-status__row {
  display: flex;
  gap: 10px;
  align-items: flex-start;
}

.store-status__dot {
  flex: none;
  width: 10px;
  height: 10px;
  margin-top: 5px;
  border-radius: 50%;
}

.store-status__dot--success {
  background: var(--ff-success-dot);
}

.store-status__dot--attention {
  background: var(--ff-warning-dot);
}

.store-status__dot--neutral {
  background: var(--ff-text-3);
}

.store-status__text {
  min-width: 0;
}

.store-status__name {
  font-size: 13px;
  color: var(--ff-text-3);
  overflow-wrap: anywhere;
}

.store-status__state {
  font-size: 14px;
  font-weight: 700;
}

.store-status__error {
  margin: 0;
  font-size: 13px;
  color: var(--ff-error);
}
</style>
