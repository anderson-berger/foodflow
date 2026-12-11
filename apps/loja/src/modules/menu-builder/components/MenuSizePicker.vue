<script setup lang="ts">
// Os tamanhos da grade (spec 013, seção 9). Quem decide se a troca vale é a página.
import type { PublicGrid } from '@foodflow/contracts';

defineProps<{ grid: PublicGrid; selectedId: string }>();
defineEmits<{ select: [sizeId: string] }>();
</script>

<template>
  <div class="sizes" role="group" aria-label="Tamanho">
    <button
      v-for="size in grid.sizes"
      :key="size.id"
      type="button"
      class="size"
      :aria-pressed="size.id === selectedId"
      @click="$emit('select', size.id)"
    >
      <span class="size__name">{{ size.name }}</span>
      {{ ' ' }}
      <span class="size__parts">
        {{
          size.maxParts === 1 ? `1 ${grid.partLabel}` : `${size.maxParts} ${grid.partLabelPlural}`
        }}
      </span>
    </button>
  </div>
</template>

<style scoped>
.sizes {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(132px, 1fr));
  gap: var(--ff-space-2);
}

.size {
  display: flex;
  flex-direction: column;
  justify-content: center;
  box-sizing: border-box;
  min-width: 0;
  height: 72px;
  padding: 0 var(--ff-space-4);
  border: 1px solid var(--ff-line);
  border-radius: var(--ff-radius-md);
  background: var(--ff-surface);
  color: var(--ff-ink);
  font: inherit;
  text-align: left;
  overflow-wrap: normal;
  cursor: pointer;
}

.size[aria-pressed='true'] {
  /* A borda de 2 px come 1 px do respiro, para o cartão não crescer. */
  padding: 0 calc(var(--ff-space-4) - 1px);
  border: 2px solid var(--ff-primary);
  background: var(--ff-primary-soft);
}

.size:focus-visible {
  outline: 3px solid var(--ff-ink);
  outline-offset: 2px;
}

.size__name {
  font-weight: 700;
}

.size__parts {
  color: var(--ff-ink-2);
  font-size: 14px;
  line-height: 20px;
}
</style>
