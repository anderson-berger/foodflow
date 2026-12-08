<script setup lang="ts">
// A página do pedido (spec 006, 10.3; decisão 116). O token vem do fragmento da URL, que o
// navegador não manda ao servidor. As regras são do useOrderTracking.
import {
  symRoundedCancel,
  symRoundedCheckCircle,
  symRoundedCloudOff,
  symRoundedReceiptLong,
  symRoundedSchedule,
  symRoundedSkillet,
  symRoundedStorefront,
  symRoundedTwoWheeler,
} from '@quasar/extras/material-symbols-rounded';
import { QIcon } from 'quasar';
import { computed, onMounted, shallowRef } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import {
  formatCents,
  isOrderOpen,
  paymentLabel,
  statusLabel,
  timeline,
  useOrderTracking,
} from '@foodflow/store-core';
import UiAlert from '../../../ui/UiAlert.vue';
import UiButton from '../../../ui/UiButton.vue';
import UiEmpty from '../../../ui/UiEmpty.vue';
import UiPrice from '../../../ui/UiPrice.vue';

const route = useRoute();
const router = useRouter();
// Sem o "#"; o fragmento não é um seletor, por isso o router não rola até ele.
const token = route.hash.replace(/^#/, '');
const tracking = useOrderTracking(token);
const { state, order, offline } = tracking;

onMounted(() => void tracking.load());

const steps = computed(() => (order.value ? timeline(order.value) : []));
const open = computed(() => (order.value ? isOrderOpen(order.value.status) : false));
const reason = computed(() =>
  order.value && ['rejected', 'cancelled'].includes(order.value.status)
    ? order.value.statusReason
    : null,
);

const pixField = shallowRef<HTMLInputElement | null>(null);
const copied = shallowRef(false);
async function copyPix() {
  const payload = order.value?.pixPayload;
  if (!payload) return;
  try {
    await navigator.clipboard.writeText(payload);
    copied.value = true;
    setTimeout(() => (copied.value = false), 2000);
  } catch {
    // Sem a API da área de transferência: deixa o campo selecionado.
    pixField.value?.select();
  }
}

const STATUS_ICONS: Record<string, string> = {
  pending: symRoundedSchedule,
  accepted: symRoundedSchedule,
  preparing: symRoundedSkillet,
  out_for_delivery: symRoundedTwoWheeler,
  ready: symRoundedStorefront,
  completed: symRoundedCheckCircle,
  rejected: symRoundedCancel,
  cancelled: symRoundedCancel,
};
const tone = computed(() => {
  const status = order.value?.status;
  if (status === 'completed') return 'success';
  if (status === 'rejected' || status === 'cancelled') return 'error';
  return 'open';
});
</script>

<template>
  <main v-if="state === 'loading'" class="order" aria-busy="true" aria-label="Carregando">
    <div class="skeleton skeleton--card" />
    <div v-for="n in 4" :key="n" class="skeleton skeleton--line" />
  </main>

  <main v-else-if="state === 'not-found'" class="order order--state">
    <UiEmpty
      :level="1"
      :icon="symRoundedReceiptLong"
      title="Pedido não encontrado"
      text="Confira o link do pedido."
    >
      <template #action>
        <UiButton @click="router.push('/')">Voltar à loja</UiButton>
      </template>
    </UiEmpty>
  </main>

  <main v-else-if="state === 'error' || !order" class="order order--state">
    <div role="alert">
      <UiEmpty
        :level="1"
        :icon="symRoundedCloudOff"
        title="Algo deu errado"
        text="Não foi possível carregar o pedido."
      >
        <template #action>
          <UiButton @click="tracking.load">Tentar de novo</UiButton>
        </template>
      </UiEmpty>
    </div>
  </main>

  <main v-else class="order">
    <header class="order__header">
      <h1 class="order__number">Pedido #{{ order.number }}</h1>
      <div :class="['status', `status--${tone}`]" role="status" aria-live="polite">
        <QIcon
          class="status__icon"
          :name="STATUS_ICONS[order.status]"
          size="32px"
          aria-hidden="true"
        />
        <div>
          <h2 class="status__label">{{ statusLabel(order.status, order.fulfillment) }}</h2>
          <p v-if="open" class="status__eta">
            Previsão: {{ order.minutes.min }}–{{ order.minutes.max }} min
          </p>
        </div>
      </div>
      <UiAlert v-if="offline" kind="info">Sem conexão. Tentando de novo.</UiAlert>
      <UiAlert v-if="reason" kind="error">Motivo: {{ reason }}</UiAlert>
    </header>

    <ol class="timeline" aria-label="Andamento do pedido">
      <li
        v-for="step in steps"
        :key="step.status"
        :class="['timeline__step', `timeline__step--${step.state}`]"
        :aria-current="step.state === 'current' ? 'step' : undefined"
      >
        {{ step.label }}
      </li>
    </ol>

    <section v-if="order.pixPayload" class="card" aria-labelledby="pix-title">
      <h2 id="pix-title" class="card__title">Pague com Pix</h2>
      <div class="pix">
        <input
          ref="pixField"
          class="pix__field"
          type="text"
          readonly
          aria-label="Pix copia e cola"
          :value="order.pixPayload"
        />
        <UiButton @click="copyPix">{{ copied ? 'Copiado' : 'Copiar' }}</UiButton>
      </div>
      <p class="small">Depois de pagar, envie o comprovante pelo WhatsApp do restaurante</p>
    </section>

    <section class="card" aria-labelledby="items-title">
      <h2 id="items-title" class="card__title">Itens</h2>
      <ul class="items">
        <li v-for="(item, index) in order.items" :key="index" class="row items__item">
          <span class="items__name">
            <span class="items__text">{{ item.quantity }}x {{ item.name }}</span>
            <small v-if="item.sizeName" class="small">{{ item.sizeName }}</small>
          </span>
          <UiPrice :cents="item.totalCents" />
        </li>
      </ul>
      <dl class="totals">
        <div class="row">
          <dt>Subtotal</dt>
          <dd><UiPrice :cents="order.subtotalCents" /></dd>
        </div>
        <div class="row">
          <dt>Taxa de entrega</dt>
          <dd v-if="order.deliveryFeeCents === 0">Grátis</dd>
          <dd v-else><UiPrice :cents="order.deliveryFeeCents" /></dd>
        </div>
        <div v-if="order.discountCents > 0" class="row">
          <dt>Desconto ({{ order.couponCode }})</dt>
          <dd>− <UiPrice :cents="order.discountCents" /></dd>
        </div>
        <div class="row totals__total">
          <dt>Total</dt>
          <dd><UiPrice :cents="order.totalCents" size="lg" /></dd>
        </div>
      </dl>
      <p class="small">
        Pagamento: {{ paymentLabel(order.paymentMethod) }}
        <template v-if="order.changeForCents">
          · Troco para {{ formatCents(order.changeForCents) }}
        </template>
      </p>
    </section>

    <p class="unit">
      {{ order.unit.name }}
      <a v-if="order.unit.phone" :href="`tel:+55${order.unit.phone}`">{{ order.unit.phone }}</a>
    </p>
    <UiButton variant="tertiary" @click="router.push('/')">Voltar à loja</UiButton>
  </main>
</template>

<style scoped>
.order {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: var(--ff-space-4);
  box-sizing: border-box;
  max-width: 640px;
  margin: 0 auto;
  padding: var(--ff-space-4);
  color: var(--ff-ink);
}
.order--state {
  padding-top: var(--ff-space-7);
}
.order > .ui-button {
  align-self: center;
}

.order__header {
  display: grid;
  gap: var(--ff-space-3);
}
.order__number {
  margin: 0;
  font-family: var(--ff-font-display);
  font-size: 28px;
  font-weight: 800;
  line-height: 32px;
}

.status {
  display: flex;
  align-items: center;
  gap: var(--ff-space-3);
  padding: var(--ff-space-4);
  border-radius: var(--ff-radius-lg);
  color: var(--ff-ink);
}
.status--open {
  background: var(--ff-primary-soft);
}
.status--success {
  background: var(--ff-success-soft);
}
.status--error {
  background: var(--ff-error-soft);
}
.status__icon {
  flex: none;
}
.status__label {
  margin: 0;
  font-family: var(--ff-font-display);
  font-size: 20px;
  font-weight: 700;
  line-height: 24px;
}
.status__eta {
  margin: var(--ff-space-1) 0 0;
  font-size: 14px;
  line-height: 20px;
}

.timeline {
  display: grid;
  margin: 0;
  padding: 0;
  list-style: none;
}
.timeline__step {
  position: relative;
  padding: 0 0 var(--ff-space-4) var(--ff-space-5);
  color: var(--ff-ink-2);
}
.timeline__step::before {
  content: '';
  position: absolute;
  top: 5px;
  left: 0;
  box-sizing: border-box;
  width: 12px;
  height: 12px;
  border: 2px solid var(--ff-line);
  border-radius: var(--ff-radius-pill);
  background: var(--ff-surface);
}
.timeline__step::after {
  content: '';
  position: absolute;
  top: 17px;
  bottom: -5px;
  left: 5px;
  width: 2px;
  background: var(--ff-line);
}
.timeline__step:last-child::after {
  display: none;
}
.timeline__step--done {
  color: var(--ff-ink);
}
.timeline__step--done::before {
  border-color: var(--ff-primary);
  background: var(--ff-primary);
}
.timeline__step--done::after {
  background: var(--ff-primary);
}
.timeline__step--current {
  color: var(--ff-ink);
  font-weight: 700;
}
.timeline__step--current::before {
  border-color: var(--ff-primary);
  background: var(--ff-primary);
  box-shadow: 0 0 0 4px var(--ff-primary-soft);
}

.card {
  box-sizing: border-box;
  padding: var(--ff-space-4);
  border: 1px solid var(--ff-line);
  border-radius: var(--ff-radius-lg);
  background: var(--ff-surface);
}
.card__title {
  margin: 0 0 var(--ff-space-2);
  font-family: var(--ff-font-display);
  font-size: 20px;
  font-weight: 700;
  line-height: 24px;
}
.small {
  margin: var(--ff-space-2) 0 0;
  color: var(--ff-ink-2);
  font-size: 14px;
  line-height: 20px;
}

.pix {
  display: grid;
  gap: var(--ff-space-2);
}
.pix__field {
  box-sizing: border-box;
  width: 100%;
  height: 48px;
  min-width: 0;
  padding: 0 var(--ff-space-3);
  border: 1px solid var(--ff-field-border);
  border-radius: var(--ff-radius-md);
  background: var(--ff-surface);
  color: var(--ff-ink);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 14px;
  text-overflow: ellipsis;
}
.pix__field:focus {
  border: 2px solid var(--ff-primary);
  padding: 0 calc(var(--ff-space-3) - 1px);
}
@media (min-width: 640px) {
  .pix {
    grid-template-columns: 1fr auto;
  }
}

.items {
  margin: 0;
  padding: 0;
  list-style: none;
}
.items__item {
  padding: var(--ff-space-3) 0;
  border-top: 1px solid var(--ff-line);
}
.items__name {
  display: grid;
  min-width: 0;
  overflow-wrap: anywhere;
}
.items__text {
  font-weight: 700;
}
.items .small {
  margin: 0;
}
.row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--ff-space-3);
}
.totals {
  display: grid;
  gap: var(--ff-space-2);
  margin: 0;
  padding-top: var(--ff-space-3);
  border-top: 1px solid var(--ff-line);
}
.totals dt,
.totals dd {
  margin: 0;
}
.totals__total {
  align-items: center;
  font-family: var(--ff-font-display);
  font-size: 20px;
  font-weight: 700;
}

.unit {
  margin: 0;
  display: flex;
  flex-wrap: wrap;
  gap: var(--ff-space-2);
  color: var(--ff-ink-2);
  font-size: 14px;
  line-height: 20px;
}
.unit a {
  color: var(--ff-primary);
}

.skeleton {
  border-radius: var(--ff-radius-lg);
  background: var(--ff-surface-sunken);
}
.skeleton--card {
  height: 96px;
}
.skeleton--line {
  height: 20px;
  border-radius: var(--ff-radius-xs);
}
</style>
