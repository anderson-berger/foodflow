<script setup lang="ts">
// Horários, entrega ou pagamento de uma unidade, com o estado e os avisos da operação.
import { onMounted } from 'vue';
import DeliveryTab from '../tabs/DeliveryTab.vue';
import PaymentTab from '../tabs/PaymentTab.vue';
import ShiftsTab from '../tabs/ShiftsTab.vue';
import { useUnitOperation } from '../useUnitOperation';

const props = defineProps<{ unitId: string; tab: 'horarios' | 'entrega' | 'pagamento' }>();

const operation = useUnitOperation(props.unitId);

onMounted(() => void operation.load());
</script>

<template>
  <div>
    <q-banner v-if="operation.notice.value" class="bg-orange-1 q-mb-md" role="alert">
      {{ operation.notice.value }}
    </q-banner>
    <q-banner v-if="operation.error.value" class="bg-red-1 text-negative q-mb-md" role="alert">
      {{ operation.error.value }}
      <template #action>
        <q-btn flat label="Recarregar" @click="operation.load" />
      </template>
    </q-banner>
    <q-banner v-if="operation.success.value" class="bg-green-1 q-mb-md" role="status">
      {{ operation.success.value }}
    </q-banner>

    <ShiftsTab v-if="tab === 'horarios'" :unit-id="unitId" :state="operation" />
    <DeliveryTab v-else-if="tab === 'entrega'" :unit-id="unitId" :state="operation" />
    <PaymentTab v-else :unit-id="unitId" :state="operation" />
  </div>
</template>
