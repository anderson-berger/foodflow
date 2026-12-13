<script setup lang="ts">
import { formatPostalCode, type StaffOrder } from '@foodflow/contracts';
import { useQuasar } from 'quasar';
import { computed, ref } from 'vue';
import FfNotice from '../../../components/ui/FfNotice.vue';
import FfTag from '../../../components/ui/FfTag.vue';
import { useSessionStore } from '../../../stores/session';
import { formatCents } from '../../menu/money';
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
  <q-dialog :model-value="order !== null" :maximized="$q.screen.lt.sm" @update:model-value="close">
    <q-card v-if="order" class="detail">
      <div class="detail__scroll">
        <header class="detail__head">
          <h2 class="detail__title">#{{ order.number }}</h2>
          <FfTag tone="primary" :label="STATUS_LABELS[order.status]" />
        </header>
        <p class="detail__meta">
          {{ time }} · prazo {{ order.minutes.min }}–{{ order.minutes.max }} min
        </p>

        <section class="detail__section">
          <h3 class="detail__subtitle">Cliente</h3>
          <div class="detail__strong">{{ order.customer.name }} · {{ order.customer.phone }}</div>
          <div v-if="order.fulfillment === 'pickup'">Retirada</div>
          <div v-else>
            {{ [order.neighborhoodName, order.addressLine].filter(Boolean).join(' · ') }}
            <span v-if="order.addressDetails"> · {{ order.addressDetails }}</span>
            <div v-if="order.postalCode">CEP {{ formatPostalCode(order.postalCode) }}</div>
          </div>
        </section>

        <section class="detail__section">
          <h3 class="detail__subtitle">Itens</h3>
          <div v-for="(item, index) in items" :key="index" class="detail__item">
            <div class="detail__line detail__strong">
              <span>{{ item.title }}</span>
              <span>{{ formatCents(item.totalCents) }}</span>
            </div>
            <div v-for="(line, i) in item.lines" :key="i" class="detail__sub">{{ line }}</div>
          </div>
          <div v-if="order.notes" class="detail__notes">Obs. do pedido: {{ order.notes }}</div>
        </section>

        <section class="detail__section">
          <h3 class="detail__subtitle">Pagamento</h3>
          <div class="detail__line">
            <span>Subtotal</span><span>{{ formatCents(order.subtotalCents) }}</span>
          </div>
          <div class="detail__line">
            <span>Taxa de entrega</span><span>{{ formatCents(order.deliveryFeeCents) }}</span>
          </div>
          <div v-if="coupon" class="detail__line">
            <span>{{ coupon.label }}</span><span>{{ coupon.value }}</span>
          </div>
          <div class="detail__line detail__total">
            <span>Total</span><span>{{ formatCents(order.totalCents) }}</span>
          </div>
          <div class="detail__pay">
            {{ PAYMENT_LABELS[order.paymentMethod] }}
            <span v-if="order.changeForCents !== null">
              · troco para {{ formatCents(order.changeForCents) }}
            </span>
            <FfTag
              v-if="order.paymentMethod === 'pix' && order.paymentStatus === 'pending'"
              tone="attention"
              label="Pix pendente"
            />
          </div>
        </section>

        <div v-if="order.statusReason" class="detail__reason">Motivo: {{ order.statusReason }}</div>
        <FfNotice v-if="refund" tone="attention">{{ refund }}</FfNotice>
        <FfNotice v-if="notice">{{ notice }}</FfNotice>
        <FfNotice v-if="error" tone="error">{{ error }}</FfNotice>
      </div>

      <footer class="detail__actions">
        <q-btn
          v-for="action in actions"
          :key="action.to"
          :label="action.label"
          :loading="busy"
          :disable="busy"
          @click="onAction(action)"
          :color="action.needsReason ? 'negative' : 'primary'"
          :flat="action.needsReason"
          :unelevated="!action.needsReason"
          no-caps
        />
        <q-btn
          v-if="payment"
          :label="payment.label"
          :loading="busy"
          :disable="busy"
          @click="setPayment(order, payment.paid)"
          outline
          no-caps
        />
        <q-btn label="Fechar" @click="close" outline no-caps />
      </footer>

      <ReasonDialog
        :model-value="asking !== null"
        :title="askTitle"
        @update:model-value="asking = null"
        @confirm="confirmReason"
      />
    </q-card>
  </q-dialog>
</template>

<style scoped>
.detail {
  display: flex;
  flex-direction: column;
  width: min(32rem, 100vw);
  max-height: 92vh;
  border-radius: var(--ff-radius-card);
}

.detail__scroll {
  flex: 1 1 auto;
  min-height: 0;
  padding: 24px 24px 8px;
  overflow-y: auto;
}

.detail__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.detail__title {
  line-height: 1.3;
  margin: 0;
  font-family: var(--ff-font-display);
  font-size: 28px;
  font-weight: 700;
}

.detail__meta {
  margin: 4px 0 0;
  font-size: 13px;
  color: var(--ff-text-3);
}

.detail__section {
  padding-top: 18px;
  margin-top: 18px;
  border-top: 1px solid var(--ff-divider);
}

.detail__subtitle {
  line-height: 1.3;
  margin: 0 0 8px;
  font-size: 13px;
  font-weight: 600;
  color: var(--ff-text-secondary);
}

.detail__strong {
  font-weight: 600;
}

.detail__item {
  margin-bottom: 10px;
}

.detail__sub {
  padding-left: 12px;
  font-size: 14px;
  color: var(--ff-text-secondary);
}

.detail__notes {
  margin-top: 8px;
}

.detail__line {
  display: flex;
  justify-content: space-between;
  gap: 12px;
}

.detail__total {
  margin-top: 4px;
  font-size: 17px;
  font-weight: 700;
}

.detail__pay {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
  margin-top: 8px;
  color: var(--ff-text-secondary);
}

.detail__reason {
  margin: 16px 0;
}

.detail__actions {
  display: flex;
  flex: 0 0 auto;
  flex-wrap: wrap;
  gap: 8px;
  justify-content: flex-end;
  padding: 16px 24px 20px;
  background: var(--ff-surface);
  border-top: 1px solid var(--ff-divider);
}

@media (max-width: 599px) {
  .detail {
    max-height: none;
    border-radius: 0;
  }
}
</style>
