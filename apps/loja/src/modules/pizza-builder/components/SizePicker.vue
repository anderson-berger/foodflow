<script setup lang="ts">
// Os tamanhos (spec 001, 001c, item 3). Quem decide se a troca vale é a página.
import type { PublicPizzaCatalog } from '@foodflow/contracts';

defineProps<{ sizes: PublicPizzaCatalog['sizes']; selectedId: string }>();
defineEmits<{ select: [sizeId: string] }>();
</script>

<template>
  <div class="sizes" role="group" aria-label="Tamanho">
    <button
      v-for="size in sizes"
      :key="size.id"
      type="button"
      class="size"
      :aria-pressed="size.id === selectedId"
      @click="$emit('select', size.id)"
    >
      <span class="size__name">{{ size.name }}</span>
      {{ ' ' }}
      <span class="size__flavors">
        {{ size.maxFlavors === 1 ? '1 sabor' : `${size.maxFlavors} sabores` }}
      </span>
    </button>
  </div>
</template>

<style scoped>
.sizes {
  display: grid;
  /* Dois por linha em 360 px; quantos couberem em telas largas. */
  grid-template-columns: repeat(auto-fill, minmax(130px, 1fr));
  gap: 8px;
}

.size {
  display: flex;
  flex-direction: column;
  min-width: 0;
  padding: 12px;
  border: 2px solid var(--ff-color-border);
  border-radius: 12px;
  background: var(--ff-color-surface);
  color: inherit;
  font: inherit;
  overflow-wrap: anywhere;
  cursor: pointer;
}

.size[aria-pressed='true'] {
  border-color: var(--ff-color-primary);
  background: var(--ff-color-badge-background);
}

.size__name {
  font-weight: 700;
}

.size__flavors {
  color: var(--ff-color-text-muted);
  font-size: 0.85rem;
}
</style>
