<script setup lang="ts">
// Abas em pílula. Com `to` em cada aba, vira navegação por rota (aria-current).
// Sem `to`, é um tablist: setas mudam a aba e só a ativa entra no Tab.
import { ref } from 'vue';
import { RouterLink } from 'vue-router';

export interface FfTab {
  value: string;
  label: string;
  count?: number | undefined;
  to?: string | undefined;
}

const props = defineProps<{ tabs: FfTab[]; label: string }>();
const model = defineModel<string>();
const items = ref<HTMLElement[]>([]);

const byRoute = () => props.tabs.some((tab) => tab.to !== undefined);

function onKey(event: KeyboardEvent, index: number) {
  if (byRoute()) return;
  const forward = event.key === 'ArrowRight';
  const backward = event.key === 'ArrowLeft';
  if (!forward && !backward) return;
  event.preventDefault();
  const count = props.tabs.length;
  const next = (index + (forward ? 1 : -1) + count) % count;
  model.value = props.tabs[next]!.value;
  items.value[next]?.focus();
}
</script>

<template>
  <div class="ff-tabs" :role="byRoute() ? undefined : 'tablist'" :aria-label="label">
    <template v-for="(tab, index) in tabs" :key="tab.value">
      <RouterLink
        v-if="tab.to"
        ref="items"
        :to="tab.to"
        class="ff-tabs__item"
        active-class="ff-tabs__item--on"
        aria-current-value="page"
      >
        {{ tab.label }}
        <span v-if="tab.count !== undefined" class="ff-tabs__count">{{ tab.count }}</span>
      </RouterLink>
      <button
        v-else
        ref="items"
        type="button"
        role="tab"
        class="ff-tabs__item"
        :class="{ 'ff-tabs__item--on': tab.value === model }"
        :aria-selected="tab.value === model"
        :tabindex="tab.value === model ? 0 : -1"
        @click="model = tab.value"
        @keydown="onKey($event, index)"
      >
        {{ tab.label }}
        <span v-if="tab.count !== undefined" class="ff-tabs__count">{{ tab.count }}</span>
      </button>
    </template>
  </div>
</template>

<style scoped>
.ff-tabs {
  display: flex;
  gap: 8px;
  max-width: 100%;
  padding: 2px;
  overflow-x: auto;
  scrollbar-width: none;
}

.ff-tabs::-webkit-scrollbar {
  display: none;
}

.ff-tabs__item {
  display: inline-flex;
  flex: 0 0 auto;
  gap: 8px;
  align-items: center;
  min-height: 44px;
  padding: 0 18px;
  font: inherit;
  font-size: 15px;
  font-weight: 600;
  color: var(--ff-text-secondary);
  text-decoration: none;
  white-space: nowrap;
  cursor: pointer;
  background: transparent;
  border: 0;
  border-radius: 999px;
}

.ff-tabs__item:hover {
  background: var(--ff-primary-soft);
}

.ff-tabs__item:focus-visible {
  outline: 2px solid var(--ff-primary);
  outline-offset: 2px;
}

.ff-tabs__item--on {
  color: var(--ff-primary);
  background: var(--ff-primary-soft);
}

.ff-tabs__count {
  min-width: 22px;
  padding: 1px 7px;
  font-size: 12px;
  font-weight: 700;
  text-align: center;
  background: var(--ff-surface);
  border-radius: 999px;
}
</style>
