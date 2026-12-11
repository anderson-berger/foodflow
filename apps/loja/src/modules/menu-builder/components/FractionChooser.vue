<script setup lang="ts">
// Veio de modules/pizza-builder/components/FractionChooser.vue (cardápio antigo, removido na spec 013).
// Onde vai uma opção: na pizza inteira ou em frações (spec 001, 001c, item 4).
import UiChip from '../../../ui/UiChip.vue';

const props = defineProps<{
  /** O texto da escolha "item inteiro"; o padrão é o da pizza. */
  wholeLabel?: string;
  /** O nome da parte no singular ("sabor"): com ele, o chip diz "1º sabor · nome". */
  partLabel?: string;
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
      {{ wholeLabel ?? 'Pizza inteira' }}
    </UiChip>
    <UiChip
      v-for="(name, position) in flavorNames"
      :key="position"
      mode="toggle"
      :active="positions?.includes(position) ?? false"
      @click="toggle(position)"
    >
      {{ partLabel ? `${position + 1}º ${partLabel}` : `${position + 1}ª` }} · {{ name }}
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
