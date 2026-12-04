<script setup lang="ts">
// A página do pedido (spec 006, 10.3; decisão 116). O token vem do fragmento da URL, que o
// navegador não manda ao servidor. As regras são do useOrderTracking.
import { computed, onMounted, shallowRef } from 'vue';
import { useRoute } from 'vue-router';
import {
  formatCents,
  isOrderOpen,
  paymentLabel,
  statusLabel,
  timeline,
  useOrderTracking,
} from '@foodflow/store-core';

const route = useRoute();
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
</script>

<template>
  <q-layout view="hhh lpr fFf">
    <q-page-container>
      <q-page v-if="state === 'loading'" class="flex flex-center">
        <q-spinner color="primary" size="3em" aria-label="Carregando" />
      </q-page>

      <q-page v-else-if="state === 'not-found'" class="column flex-center text-center q-pa-lg">
        <h1 class="text-h5 q-mb-md">Pedido não encontrado</h1>
        <q-btn color="primary" no-caps label="Voltar à loja" to="/" />
      </q-page>

      <q-page
        v-else-if="state === 'error' || !order"
        class="column flex-center text-center q-pa-lg"
      >
        <p role="alert">Não foi possível carregar o pedido.</p>
        <q-btn color="primary" no-caps label="Tentar de novo" @click="tracking.load" />
      </q-page>

      <q-page v-else class="order">
        <h1 class="order__number">Pedido #{{ order.number }}</h1>
        <p class="order__status">{{ statusLabel(order.status, order.fulfillment) }}</p>
        <p v-if="offline" class="order__offline" role="status">Sem conexão. Tentando de novo.</p>
        <p v-if="reason" class="order__reason">Motivo: {{ reason }}</p>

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

        <p v-if="open" class="order__eta">
          Previsão: {{ order.minutes.min }}–{{ order.minutes.max }} min
        </p>

        <section v-if="order.pixPayload" class="pix" aria-labelledby="pix-title">
          <h2 id="pix-title" class="order__title">Pague com Pix</h2>
          <input
            ref="pixField"
            class="pix__field"
            type="text"
            readonly
            aria-label="Pix copia e cola"
            :value="order.pixPayload"
          />
          <q-btn color="primary" no-caps :label="copied ? 'Copiado' : 'Copiar'" @click="copyPix" />
          <p class="pix__hint">Depois de pagar, envie o comprovante pelo WhatsApp do restaurante</p>
        </section>

        <section aria-labelledby="items-title">
          <h2 id="items-title" class="order__title">Itens</h2>
          <ul class="order__items">
            <li v-for="(item, index) in order.items" :key="index" class="order__row">
              <span>
                {{ item.quantity }}x {{ item.name }}
                <small v-if="item.sizeName" class="order__muted">{{ item.sizeName }}</small>
              </span>
              <span>{{ formatCents(item.totalCents) }}</span>
            </li>
          </ul>
          <dl class="order__totals">
            <div class="order__row">
              <dt>Subtotal</dt>
              <dd>{{ formatCents(order.subtotalCents) }}</dd>
            </div>
            <div class="order__row">
              <dt>Taxa de entrega</dt>
              <dd>
                {{ order.deliveryFeeCents === 0 ? 'Grátis' : formatCents(order.deliveryFeeCents) }}
              </dd>
            </div>
            <div class="order__row order__total">
              <dt>Total</dt>
              <dd>{{ formatCents(order.totalCents) }}</dd>
            </div>
          </dl>
          <p class="order__muted">
            Pagamento: {{ paymentLabel(order.paymentMethod) }}
            <template v-if="order.changeForCents">
              · Troco para {{ formatCents(order.changeForCents) }}
            </template>
          </p>
        </section>

        <p class="order__unit">
          {{ order.unit.name }}
          <a v-if="order.unit.phone" :href="`tel:+55${order.unit.phone}`">{{ order.unit.phone }}</a>
        </p>
        <q-btn flat no-caps color="primary" label="Voltar à loja" to="/" />
      </q-page>
    </q-page-container>
  </q-layout>
</template>

<style scoped>
.order {
  display: flex;
  flex-direction: column;
  gap: 12px;
  max-width: 640px;
  margin: 0 auto;
  padding: 16px;
}

.order__number {
  margin: 0;
  font-size: 1.75rem;
  font-weight: 700;
}

.order__status {
  margin: 0;
  font-size: 1.1rem;
  font-weight: 700;
  color: var(--ff-color-primary);
}

.order__offline {
  margin: 0;
  padding: 8px 12px;
  border-radius: 4px;
  background: var(--ff-color-closed-background);
  color: var(--ff-color-closed-text);
}

.order__reason {
  margin: 0;
  padding: 8px 12px;
  border-radius: 4px;
  background: var(--ff-color-soldout-background);
  color: var(--ff-color-soldout-text);
}

.order__eta,
.order__unit {
  margin: 0;
}

.order__title {
  margin: 0 0 8px;
  font-size: 1.1rem;
  font-weight: 700;
}

.order__muted {
  color: var(--ff-color-text-muted);
}

.order__items,
.order__totals {
  margin: 0;
  padding: 0;
  list-style: none;
}

.order__totals dd {
  margin: 0;
}

.order__row {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  padding: 4px 0;
}

.order__total {
  font-weight: 700;
}

.timeline {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.timeline__step {
  padding-left: 12px;
  border-left: 4px solid var(--ff-color-border);
  color: var(--ff-color-text-muted);
}

.timeline__step--done {
  border-left-color: var(--ff-color-open-text);
  color: var(--ff-color-text);
}

.timeline__step--current {
  border-left-color: var(--ff-color-primary);
  color: var(--ff-color-text);
  font-weight: 700;
}

.pix {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px;
  border: 1px solid var(--ff-color-border);
  border-radius: 8px;
  background: var(--ff-color-surface);
}

.pix__field {
  padding: 10px 8px;
  border: 1px solid var(--ff-color-border);
  border-radius: 4px;
  background: var(--ff-color-background);
  color: var(--ff-color-text);
  font: inherit;
}

.pix__hint {
  margin: 0;
  color: var(--ff-color-text-muted);
}
</style>
