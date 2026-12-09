<script setup lang="ts">
// Horários, entrega ou pagamento de uma unidade, com o estado e os avisos da operação.
import { onMounted } from 'vue';
import FfButton from '../../../components/ui/FfButton.vue';
import FfNotice from '../../../components/ui/FfNotice.vue';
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
    <FfNotice v-if="operation.notice.value" tone="attention">{{ operation.notice.value }}</FfNotice>
    <FfNotice v-if="operation.error.value" tone="error">
      {{ operation.error.value }}
      <template #action>
        <FfButton variant="text" compact label="Recarregar" @click="operation.load" />
      </template>
    </FfNotice>
    <FfNotice v-if="operation.success.value">{{ operation.success.value }}</FfNotice>

    <ShiftsTab v-if="tab === 'horarios'" :unit-id="unitId" :state="operation" />
    <DeliveryTab v-else-if="tab === 'entrega'" :unit-id="unitId" :state="operation" />
    <PaymentTab v-else :unit-id="unitId" :state="operation" />
  </div>
</template>
