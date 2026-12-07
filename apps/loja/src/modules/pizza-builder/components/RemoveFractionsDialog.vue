<script setup lang="ts">
// A pergunta da troca para um tamanho menor (spec 001, 001c, item 3; spec 003, 7.1). A página
// monta o componente só enquanto há uma troca pendente, então as marcas começam sempre vazias.
import type { PublicPizzaCatalog } from '@foodflow/contracts';
import { computed, shallowRef } from 'vue';
import UiButton from '../../../ui/UiButton.vue';
import UiChoice from '../../../ui/UiChoice.vue';
import UiLayer from '../../../ui/UiLayer.vue';

const props = defineProps<{
  size: PublicPizzaCatalog['sizes'][number];
  /** O nome do sabor de cada fração, na ordem das posições. */
  flavorNames: string[];
  mustRemove: number;
}>();
const emit = defineEmits<{ confirm: [positions: number[]]; cancel: [] }>();

const marked = shallowRef<number[]>([]);

const title = computed(() => {
  const { name, maxFlavors } = props.size;
  const flavors = maxFlavors === 1 ? '1 sabor' : `${maxFlavors} sabores`;
  return `A ${name} cabe ${flavors}. Qual quer tirar?`;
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
        v-for="(name, position) in flavorNames"
        :key="position"
        type="checkbox"
        :checked="marked.includes(position)"
        :label="`${position + 1}ª · ${name}`"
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
