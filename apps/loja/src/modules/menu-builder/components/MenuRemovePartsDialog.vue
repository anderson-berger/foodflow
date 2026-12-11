<script setup lang="ts">
// A pergunta da troca para um tamanho menor (spec 013, seção 9; molde do RemoveFractionsDialog).
// A página monta o componente só enquanto há uma troca pendente, então as marcas começam vazias.
import type { PublicGrid, PublicSize } from '@foodflow/contracts';
import { computed, shallowRef } from 'vue';
import UiButton from '../../../ui/UiButton.vue';
import UiChoice from '../../../ui/UiChoice.vue';
import UiLayer from '../../../ui/UiLayer.vue';

const props = defineProps<{
  grid: PublicGrid;
  size: PublicSize;
  /** O nome do produto de cada parte, na ordem das posições. */
  partNames: string[];
  mustRemove: number;
}>();
const emit = defineEmits<{ confirm: [positions: number[]]; cancel: [] }>();

const marked = shallowRef<number[]>([]);

const title = computed(() => {
  const { name, maxParts } = props.size;
  const parts =
    maxParts === 1 ? `1 ${props.grid.partLabel}` : `${maxParts} ${props.grid.partLabelPlural}`;
  return `${name} cabe ${parts}. Qual quer tirar?`;
});

function toggle(position: number, event: Event) {
  const on = (event.target as HTMLInputElement).checked;
  marked.value = on
    ? [...marked.value, position]
    : marked.value.filter((value) => value !== position);
}
</script>

<template>
  <!-- Fechar pelo Esc, pelo Fechar ou pelo voltar do navegador é o mesmo que cancelar. -->
  <UiLayer :model-value="true" :title="title" @update:model-value="emit('cancel')">
    <div class="remove">
      <UiChoice
        v-for="(name, position) in partNames"
        :key="position"
        type="checkbox"
        :checked="marked.includes(position)"
        :label="`${position + 1}º ${grid.partLabel} · ${name}`"
        @change="toggle(position, $event)"
      />
    </div>
    <template #footer>
      <div class="remove__actions">
        <UiButton variant="secondary" @click="emit('cancel')">Cancelar</UiButton>
        <UiButton :disabled="marked.length !== mustRemove" @click="emit('confirm', marked)">
          Confirmar
        </UiButton>
      </div>
    </template>
  </UiLayer>
</template>

<style scoped>
.remove {
  display: grid;
  gap: var(--ff-space-2);
  overflow-wrap: anywhere;
}

.remove__actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--ff-space-3);
}
</style>
