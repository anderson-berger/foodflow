<script setup lang="ts">
// As abas de categoria, fixas no topo: levam à seção e marcam a que está à vista
// (spec 003, 7.1).
import { computed, nextTick, ref, watch } from 'vue';
import UiChip from '../../../ui/UiChip.vue';
import { useSectionSpy } from '../sectionSpy';

/** `id` é o do `h2` da seção. */
const props = defineProps<{ sections: { id: string; label: string }[] }>();

const active = useSectionSpy(computed(() => props.sections.map((section) => section.id)));
const list = ref<HTMLElement | null>(null);

function go(id: string) {
  const heading = document.getElementById(id);
  if (!heading) return;
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  heading.scrollIntoView({ block: 'start', behavior: reduced ? 'auto' : 'smooth' });
  // O foco no título leva o teclado para a seção, sem outra rolagem.
  heading.focus({ preventScroll: true });
}

// A aba ativa rola para dentro da faixa.
watch(active, async () => {
  await nextTick();
  list.value
    ?.querySelector('[aria-current="true"]')
    ?.scrollIntoView({ inline: 'nearest', block: 'nearest' });
});
</script>

<template>
  <nav v-if="sections.length >= 2" ref="list" class="tabs" aria-label="Categorias">
    <UiChip
      v-for="section in sections"
      :key="section.id"
      mode="nav"
      :active="active === section.id"
      @click="go(section.id)"
    >
      {{ section.label }}
    </UiChip>
  </nav>
</template>

<style scoped>
.tabs {
  position: sticky;
  top: 0;
  z-index: 2;
  display: flex;
  align-items: center;
  gap: var(--ff-space-2);
  box-sizing: border-box;
  height: 56px;
  /* No celular, a barra vai de uma borda da tela a outra. */
  margin: 0 calc(-1 * var(--ff-space-4));
  padding: 0 var(--ff-space-4);
  overflow-x: auto;
  border-bottom: 1px solid var(--ff-line);
  background: var(--ff-background);
  scrollbar-width: none;
}
.tabs::-webkit-scrollbar {
  display: none;
}
.tabs > :deep(.ui-chip) {
  flex: none;
  white-space: nowrap;
}
@media (min-width: 1024px) {
  .tabs {
    margin: 0;
    padding: 0;
  }
}
</style>
