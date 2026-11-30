<script setup lang="ts">
// A pergunta da troca para um tamanho menor (spec 001, 001c, item 3). A página monta o
// componente só enquanto há uma troca pendente, então as marcas começam sempre vazias.
import type { PublicPizzaCatalog } from '@foodflow/contracts';
import { computed, shallowRef } from 'vue';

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
</script>

<template>
  <!-- Fechar pelo Esc ou por fora é o mesmo que cancelar. -->
  <q-dialog :model-value="true" @update:model-value="emit('cancel')">
    <q-card class="remove">
      <q-card-section>
        <h2 class="remove__title">{{ title }}</h2>
      </q-card-section>
      <q-card-section class="column q-pt-none">
        <q-checkbox
          v-for="(name, position) in flavorNames"
          :key="position"
          v-model="marked"
          :val="position"
          :label="`${position + 1}ª · ${name}`"
        />
      </q-card-section>
      <q-card-actions align="right">
        <q-btn flat no-caps color="primary" label="Cancelar" @click="emit('cancel')" />
        <q-btn
          unelevated
          no-caps
          color="primary"
          label="Confirmar"
          :disable="marked.length !== mustRemove"
          @click="emit('confirm', marked)"
        />
      </q-card-actions>
    </q-card>
  </q-dialog>
</template>

<style scoped>
.remove {
  width: 100%;
  max-width: 400px;
  overflow-wrap: anywhere;
}

.remove__title {
  margin: 0;
  font-size: 1.15rem;
  font-weight: 700;
  line-height: 1.4;
}
</style>
