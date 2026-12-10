<script setup lang="ts">
// Abas em três variantes, uma por nível de navegação: `underline` (abas da tela),
// `segmented` (sub-abas) e `pill` (filtro, o padrão). Com `to` em cada aba, vira navegação por rota (aria-current).
// Sem `to`, é um tablist: setas mudam a aba e só a ativa entra no Tab.
// Quando não cabem, as abas rolam de lado: a borda com mais abas esmaece e a ativa fica à vista.
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { RouterLink } from 'vue-router';
import { edgeFade, scrollToCenter } from './tabs-scroll';

export interface FfTab {
  value: string;
  label: string;
  count?: number | undefined;
  to?: string | undefined;
}

const props = withDefaults(
  defineProps<{ tabs: FfTab[]; label: string; variant?: 'underline' | 'segmented' | 'pill' }>(),
  { variant: 'pill' },
);
const model = defineModel<string>();
const items = ref<HTMLElement[]>([]);
const root = ref<HTMLElement | null>(null);
const fade = ref({ start: false, end: false });

function updateFade() {
  const el = root.value;
  if (el) fade.value = edgeFade(el.scrollLeft, el.clientWidth, el.scrollWidth);
}

function revealActive() {
  const el = root.value;
  const item = el?.querySelector<HTMLElement>('.ff-tabs__item--on');
  if (!el || !item) return;
  el.scrollLeft = scrollToCenter(item.offsetLeft, item.offsetWidth, el.clientWidth, el.scrollWidth);
  updateFade();
}

let observer: ResizeObserver | undefined;
onMounted(() => {
  revealActive();
  updateFade();
  if (typeof ResizeObserver === 'undefined' || !root.value) return;
  observer = new ResizeObserver(updateFade);
  observer.observe(root.value);
});
onBeforeUnmount(() => observer?.disconnect());
watch(model, () => void nextTick(revealActive));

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
  <div
    ref="root"
    class="ff-tabs"
    :class="[
      `ff-tabs--${variant}`,
      { 'ff-tabs--fade-start': fade.start, 'ff-tabs--fade-end': fade.end },
    ]"
    :role="byRoute() ? undefined : 'tablist'"
    :aria-label="label"
    @scroll.passive="updateFade"
  >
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
  position: relative;
  padding: 2px;
  overflow-x: auto;
  scrollbar-width: none;
}

/* A borda que esconde abas esmaece: sinal de que dá para rolar. */
.ff-tabs--fade-end {
  mask-image: linear-gradient(to right, #000 calc(100% - 40px), transparent);
}

.ff-tabs--fade-start {
  mask-image: linear-gradient(to left, #000 calc(100% - 40px), transparent);
}

.ff-tabs--fade-start.ff-tabs--fade-end {
  mask-image: linear-gradient(
    to right,
    transparent,
    #000 40px,
    #000 calc(100% - 40px),
    transparent
  );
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

/* Abas da tela: texto com sublinhado. */
.ff-tabs--underline {
  gap: 24px;
  padding: 0;
  border-bottom: 1px solid var(--ff-border);
}

.ff-tabs--underline .ff-tabs__item {
  padding: 0;
  margin-bottom: -1px;
  border-bottom: 2px solid transparent;
  border-radius: 0;
}

.ff-tabs--underline .ff-tabs__item:hover {
  background: transparent;
}

.ff-tabs--underline .ff-tabs__item--on {
  background: transparent;
  border-bottom-color: var(--ff-primary);
}

.ff-tabs--underline .ff-tabs__count {
  background: var(--ff-divider);
}

/* Sub-abas: trilho neutro com a ativa num botão branco. */
.ff-tabs--segmented {
  display: inline-flex;
  gap: 2px;
  padding: 3px;
  background: var(--ff-divider);
  border-radius: 999px;
}

.ff-tabs--segmented .ff-tabs__item {
  gap: 6px;
  min-height: 36px;
  padding: 0 16px;
  font-size: 14px;
}

.ff-tabs--segmented .ff-tabs__item:hover {
  background: var(--ff-border);
}

.ff-tabs--segmented .ff-tabs__item--on,
.ff-tabs--segmented .ff-tabs__item--on:hover {
  color: var(--ff-primary);
  background: var(--ff-surface);
  box-shadow: 0 1px 3px rgb(28 27 34 / 14%);
}

.ff-tabs--segmented .ff-tabs__count {
  background: var(--ff-divider);
}
</style>
