<script setup lang="ts">
// Onde vai uma opção: na pizza inteira ou em frações (spec 001, 001c, item 4).
import UiChip from '../../../ui/UiChip.vue';

const props = defineProps<{
  optionName: string;
  /** O nome do sabor de cada fração, na ordem das posições. */
  flavorNames: string[];
  /** null é a pizza inteira. */
  positions: number[] | null;
}>();
const emit = defineEmits<{ change: [positions: number[] | null] }>();

function toggle(position: number) {
  const current = props.positions ?? [];
  const next = current.includes(position)
    ? current.filter((other) => other !== position)
    : [...current, position];
  emit('change', next.length > 0 ? next : null);
}
</script>

<template>
  <div class="fractions" role="group" :aria-label="`Onde vai ${optionName}`">
    <UiChip mode="toggle" :active="positions === null" @click="emit('change', null)">
      Pizza inteira
    </UiChip>
    <UiChip
      v-for="(name, position) in flavorNames"
      :key="position"
      mode="toggle"
      :active="positions?.includes(position) ?? false"
      @click="toggle(position)"
    >
      {{ position + 1 }}ª · {{ name }}
    </UiChip>
  </div>
</template>

<style scoped>
.fractions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--ff-space-2);
  margin: var(--ff-space-2) 0 0 var(--ff-space-4);
  overflow-wrap: anywhere;
}
</style>
