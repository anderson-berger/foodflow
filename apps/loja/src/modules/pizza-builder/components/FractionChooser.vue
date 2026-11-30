<script setup lang="ts">
// Onde vai uma opção: na pizza inteira ou em frações (spec 001, 001c, item 4).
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
    <q-checkbox
      dense
      :model-value="positions === null"
      label="Pizza inteira"
      @update:model-value="emit('change', null)"
    />
    <q-checkbox
      v-for="(name, position) in flavorNames"
      :key="position"
      dense
      :model-value="positions?.includes(position) ?? false"
      :label="`${position + 1}ª · ${name}`"
      @update:model-value="toggle(position)"
    />
  </div>
</template>

<style scoped>
.fractions {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
  margin: 0 0 8px 32px;
  overflow-wrap: anywhere;
}
</style>
