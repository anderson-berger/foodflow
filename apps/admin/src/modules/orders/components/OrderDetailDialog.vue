<script setup lang="ts">
import type { StaffOrder } from '@foodflow/contracts';
import { useQuasar } from 'quasar';
import { computed, ref } from 'vue';
import { useSessionStore } from '../../../stores/session';
import { formatCents } from '../../pizza-catalog/money';
import { PAYMENT_LABELS } from '../order-board';
import { availableActions, paymentAction, refundNotice, STATUS_LABELS } from '../order-actions';
import type { OrderAction } from '../order-actions';
import { itemLines } from '../order-items';
import { couponLine } from '../order-totals';
import { useOrderActions } from '../useOrderActions';
import ReasonDialog from './ReasonDialog.vue';

const props = defineProps<{ order: StaffOrder | null; upsert: (order: StaffOrder) => void }>();
const emit = defineEmits<{ close: [] }>();

const $q = useQuasar();
const session = useSessionStore();
const { busy, error, notice, setStatus, setPayment } = useOrderActions(props.upsert);

const actions = computed(() => (props.order ? availableActions(props.order, session.can) : []));
const payment = computed(() => (props.order ? paymentAction(props.order, session.can) : null));
const refund = computed(() => (props.order ? refundNotice(props.order) : null));
const items = computed(() => props.order?.items.map(itemLines) ?? []);
const coupon = computed(() => (props.order ? couponLine(props.order) : null));
const time = computed(() =>
  props.order
    ? new Date(props.order.createdAt).toLocaleTimeString('pt-BR', {
        hour: '2-digit',
        minute: '2-digit',
      })
    : '',
);

const asking = ref<OrderAction | null>(null);
const askTitle = computed(
  () =>
    `${asking.value?.to === 'rejected' ? 'Recusar' : 'Cancelar'} o pedido #${props.order?.number}?`,
);

function onAction(action: OrderAction) {
  if (action.needsReason) asking.value = action;
  else if (props.order) void setStatus(props.order, action.to);
}

async function confirmReason(reason: string) {
  const action = asking.value;
  asking.value = null;
  if (action && props.order) await setStatus(props.order, action.to, reason);
}

function close() {
  error.value = null;
  notice.value = null;
  emit('close');
}
</script>

<template>
  <q-dialog :model-value="order !== null" :maximized="$q.screen.lt.md" @update:model-value="close">
    <q-card v-if="order" style="min-width: min(32rem, 100vw)">
      <q-card-section>
        <div class="row items-baseline justify-between">
          <span class="text-h5 text-weight-bold">#{{ order.number }}</span>
          <span class="text-subtitle1">{{ STATUS_LABELS[order.status] }}</span>
        </div>
        <div class="text-caption text-grey-8">
          {{ time }} · prazo {{ order.minutes.min }}–{{ order.minutes.max }} min
        </div>
      </q-card-section>

      <q-card-section class="q-pt-none">
        <div class="text-weight-medium">{{ order.customer.name }} · {{ order.customer.phone }}</div>
        <div v-if="order.fulfillment === 'pickup'">Retirada</div>
        <div v-else>
          {{ [order.neighborhoodName, order.addressLine].filter(Boolean).join(' · ') }}
          <span v-if="order.addressDetails"> · {{ order.addressDetails }}</span>
        </div>
      </q-card-section>

      <q-separator />
      <q-card-section>
        <div v-for="(item, index) in items" :key="index" class="q-mb-sm">
          <div class="row justify-between text-weight-medium">
            <span>{{ item.title }}</span>
            <span>{{ formatCents(item.totalCents) }}</span>
          </div>
          <div v-for="(line, i) in item.lines" :key="i" class="text-body2 q-pl-sm">{{ line }}</div>
        </div>
        <div v-if="order.notes" class="q-mt-sm">Obs. do pedido: {{ order.notes }}</div>
      </q-card-section>

      <q-separator />
      <q-card-section>
        <div class="row justify-between">
          <span>Subtotal</span><span>{{ formatCents(order.subtotalCents) }}</span>
        </div>
        <div class="row justify-between">
          <span>Taxa de entrega</span><span>{{ formatCents(order.deliveryFeeCents) }}</span>
        </div>
        <div v-if="coupon" class="row justify-between">
          <span>{{ coupon.label }}</span><span>{{ coupon.value }}</span>
        </div>
        <div class="row justify-between text-weight-bold">
          <span>Total</span><span>{{ formatCents(order.totalCents) }}</span>
        </div>
        <div class="q-mt-xs">
          {{ PAYMENT_LABELS[order.paymentMethod] }}
          <span v-if="order.changeForCents !== null">
            · troco para {{ formatCents(order.changeForCents) }}
          </span>
          <q-badge
            v-if="order.paymentMethod === 'pix' && order.paymentStatus === 'pending'"
            color="orange"
            class="q-ml-sm"
          >
            Pix pendente
          </q-badge>
        </div>
      </q-card-section>

      <q-card-section v-if="order.statusReason || refund || notice || error" class="q-pt-none">
        <div v-if="order.statusReason" class="q-mb-sm">Motivo: {{ order.statusReason }}</div>
        <q-banner v-if="refund" class="bg-orange-2 q-mb-sm">{{ refund }}</q-banner>
        <q-banner v-if="notice" class="bg-blue-1 q-mb-sm">{{ notice }}</q-banner>
        <q-banner v-if="error" class="bg-red-1 text-negative" role="alert">{{ error }}</q-banner>
      </q-card-section>

      <q-card-actions align="right" class="q-gutter-sm">
        <q-btn
          v-for="action in actions"
          :key="action.to"
          :label="action.label"
          :color="action.needsReason ? 'negative' : 'primary'"
          :flat="action.needsReason"
          :loading="busy"
          :disable="busy"
          @click="onAction(action)"
        />
        <q-btn
          v-if="payment"
          :label="payment.label"
          outline
          color="primary"
          :loading="busy"
          :disable="busy"
          @click="setPayment(order, payment.paid)"
        />
        <q-btn flat label="Fechar" @click="close" />
      </q-card-actions>

      <ReasonDialog
        :model-value="asking !== null"
        :title="askTitle"
        @update:model-value="asking = null"
        @confirm="confirmReason"
      />
    </q-card>
  </q-dialog>
</template>
