<script setup lang="ts">
// Horários, Entrega e Pagamento: a mesma moldura, a aba vem da rota.
import { computed } from 'vue';
import StoreScreen from '../components/StoreScreen.vue';
import UnitOperationPanel from '../components/UnitOperationPanel.vue';

const props = defineProps<{ tab: 'horarios' | 'entrega' | 'pagamento' }>();

const TEXTS = {
  horarios: {
    title: 'Horários',
    description:
      'Quando a loja recebe pedidos. Fora desses horários, a loja aparece fechada para o cliente.',
  },
  entrega: {
    title: 'Entrega',
    description: 'Como a loja entrega, quanto cobra, o pedido mínimo e o tempo estimado.',
  },
  pagamento: {
    title: 'Pagamento',
    description: 'As formas de pagamento que o cliente pode escolher e a chave Pix.',
  },
} as const;

const text = computed(() => TEXTS[props.tab]);
</script>

<template>
  <StoreScreen :title="text.title" :description="text.description">
    <template #default="{ unitId }">
      <UnitOperationPanel :unit-id="unitId" :tab="tab" />
    </template>
  </StoreScreen>
</template>
