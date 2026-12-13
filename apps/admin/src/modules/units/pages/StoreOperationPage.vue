<script setup lang="ts">
// Horários, Entrega e Pagamento: a mesma moldura, a aba vem da rota.
import { computed } from 'vue';
import { useActiveUnitStore } from '../../../stores/active-unit';
import { useSessionStore } from '../../../stores/session';
import StoreScreen from '../components/StoreScreen.vue';
import UnitOperationPanel from '../components/UnitOperationPanel.vue';

const props = defineProps<{ tab: 'horarios' | 'entrega' | 'pagamento' }>();

const TEXTS = {
  horarios: {
    title: 'Horários de atendimento',
    description:
      'Quando a loja recebe pedidos. Fora desses horários a vitrine continua no ar, mas mostra “Fechada” e a próxima abertura.',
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

// Pausar e Retomar, como na pílula do cabeçalho: só com a loja aberta ou pausada.
const store = useActiveUnitStore();
const session = useSessionStore();
const pauseAction = computed(() => {
  const status = store.active?.status;
  if (props.tab !== 'horarios' || !status || !session.can('units.toggle_open')) return null;
  if (status.open) return { label: 'Pausar', paused: true };
  return status.paused ? { label: 'Retomar', paused: false } : null;
});
</script>

<template>
  <StoreScreen :title="text.title" :description="text.description">
    <template v-if="pauseAction" #actions>
      <q-btn
        :label="pauseAction.label"
        :aria-label="`${pauseAction.label} a loja`"
        :disable="store.toggling"
        :color="pauseAction.paused ? undefined : 'primary'"
        :outline="pauseAction.paused"
        :unelevated="!pauseAction.paused"
        no-caps
        @click="store.setPaused(pauseAction.paused)"
      />
      <span v-if="store.toggleError" class="pause-error" role="alert">{{ store.toggleError }}</span>
    </template>
    <template #default="{ unitId }">
      <UnitOperationPanel :unit-id="unitId" :tab="tab" />
    </template>
  </StoreScreen>
</template>

<style scoped>
.pause-error {
  align-self: center;
  font-size: 12px;
  color: var(--ff-error);
}
</style>
