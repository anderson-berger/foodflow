<script setup lang="ts">
import { symRoundedArrowBack } from '@quasar/extras/material-symbols-rounded';
// O checkout (spec 006, 10.2). As regras são do useCheckout; aqui só se desenha.
import { onMounted, watch } from 'vue';
import { useRouter } from 'vue-router';
import { maskPhone, useCartStore, useCheckout, useStorefrontStore } from '@foodflow/store-core';
import StoreNotFoundPage from '../../../pages/StoreNotFoundPage.vue';
import ClosedBanner from '../../store/components/ClosedBanner.vue';
import OrderSummary from '../components/OrderSummary.vue';

const router = useRouter();
const storefront = useStorefrontStore();
const cart = useCartStore();
const checkout = useCheckout();
const { form, errors } = checkout;

const FULFILLMENT_LABELS = { delivery: 'Entrega', pickup: 'Retirada' };

onMounted(() => {
  if (cart.count === 0) return void router.replace('/');
  void checkout.open();
});

// O carrinho vazio do pedido feito não manda de volta para a loja: a página já vai para o pedido.
watch(
  () => cart.count,
  (count) => {
    if (count === 0 && !checkout.placed.value) void router.replace('/');
  },
);

async function submit() {
  const token = await checkout.submit();
  if (token) await router.push({ path: '/pedido', hash: `#${token}` });
}
</script>

<template>
  <q-layout view="hhh lpr fFf">
    <q-page-container>
      <StoreNotFoundPage v-if="storefront.status === 'not-found'" />

      <q-page
        v-else-if="storefront.status === 'error'"
        class="column flex-center text-center q-pa-lg"
      >
        <p role="alert">Não foi possível carregar a loja.</p>
        <q-btn color="primary" label="Tentar de novo" @click="checkout.open" />
      </q-page>

      <q-page v-else-if="storefront.status === 'ready' && checkout.unit.value" class="checkout">
        <header class="checkout__header">
          <q-btn flat dense no-caps :icon="symRoundedArrowBack" label="Voltar" to="/" />
          <h1 class="checkout__title">Finalizar pedido</h1>
        </header>
        <ClosedBanner v-if="!checkout.unit.value.status.open" />

        <form class="checkout__form" novalidate @submit.prevent="submit">
          <label v-if="checkout.hasUnitChoice.value" class="field">
            <span class="field__label">Unidade</span>
            <select
              class="field__select"
              name="unit"
              :value="checkout.unit.value.id"
              @change="checkout.selectUnit(($event.target as HTMLSelectElement).value)"
            >
              <option v-for="unit in checkout.openUnits.value" :key="unit.id" :value="unit.id">
                {{ unit.name }}
              </option>
            </select>
          </label>

          <q-input
            v-model="form.name"
            name="name"
            label="Nome"
            outlined
            dense
            :error="!!errors.name"
            :error-message="errors.name"
            autocomplete="name"
          />
          <q-input
            :model-value="form.phone"
            name="phone"
            label="Telefone"
            inputmode="tel"
            autocomplete="tel"
            outlined
            dense
            :error="!!errors.phone"
            :error-message="errors.phone"
            @update:model-value="form.phone = maskPhone(String($event ?? ''))"
          />
          <p v-if="checkout.hasSavedCustomer.value" class="checkout__forget">
            <q-btn
              flat
              dense
              no-caps
              color="primary"
              label="Não sou eu"
              @click="checkout.forgetMe"
            />
          </p>

          <fieldset class="group">
            <legend>Como receber</legend>
            <q-option-group
              v-model="form.fulfillment"
              type="radio"
              :options="
                checkout.fulfillments.value.map((value) => ({
                  value,
                  label: FULFILLMENT_LABELS[value],
                }))
              "
            />
            <p v-if="errors.fulfillment" class="group__error" role="alert">
              {{ errors.fulfillment }}
            </p>
          </fieldset>

          <template v-if="form.fulfillment === 'delivery'">
            <label v-if="checkout.unit.value.delivery.mode === 'neighborhoods'" class="field">
              <span class="field__label">Bairro</span>
              <select v-model="form.neighborhoodId" class="field__select" name="neighborhood">
                <option :value="null">Escolha o bairro</option>
                <option
                  v-for="n in checkout.unit.value.delivery.neighborhoods"
                  :key="n.id"
                  :value="n.id"
                >
                  {{ n.name }}
                </option>
              </select>
              <span v-if="errors.neighborhoodId" class="group__error" role="alert">{{
                errors.neighborhoodId
              }}</span>
            </label>
            <q-input
              v-model="form.addressLine"
              name="addressLine"
              label="Endereço"
              outlined
              dense
              :error="!!errors.addressLine"
              :error-message="errors.addressLine"
            />
            <q-input
              v-model="form.addressDetails"
              name="addressDetails"
              label="Complemento e referência"
              outlined
              dense
              :error="!!errors.addressDetails"
              :error-message="errors.addressDetails"
            />
          </template>

          <fieldset class="group">
            <legend>Pagamento</legend>
            <q-option-group
              v-model="form.paymentMethod"
              type="radio"
              :options="checkout.payments.value.map(({ value, label }) => ({ value, label }))"
            />
            <p v-if="errors.paymentMethod" class="group__error" role="alert">
              {{ errors.paymentMethod }}
            </p>
          </fieldset>
          <template v-if="form.paymentMethod === 'cash'">
            <q-input
              v-if="!form.noChange"
              v-model="form.changeFor"
              name="changeFor"
              label="Troco para"
              prefix="R$"
              inputmode="decimal"
              outlined
              dense
              :error="!!errors.changeFor"
              :error-message="errors.changeFor"
            />
            <q-checkbox v-model="form.noChange" label="Não preciso de troco" />
          </template>

          <q-input
            v-model="form.notes"
            name="notes"
            label="Observação"
            type="textarea"
            autogrow
            outlined
            dense
            :error="!!errors.notes"
            :error-message="errors.notes"
          />

          <OrderSummary
            :items="cart.items"
            :item-errors="checkout.itemErrors.value"
            :subtotal-cents="checkout.subtotalCents.value"
            :fee-cents="checkout.feeCents.value"
            :total-cents="checkout.totalCents.value"
            :minutes="checkout.minutes.value"
            @remove="checkout.removeItem"
          />
          <p v-if="errors.items" class="group__error" role="alert">{{ errors.items }}</p>

          <q-banner
            v-if="checkout.notice.value"
            dense
            rounded
            role="status"
            class="checkout__notice"
          >
            {{ checkout.notice.value }}
          </q-banner>
          <p v-if="checkout.message.value" class="group__error" role="alert">
            {{ checkout.message.value }}
          </p>

          <q-btn
            type="submit"
            class="full-width"
            unelevated
            no-caps
            color="primary"
            size="lg"
            :label="checkout.notice.value ? 'Confirmar pedido' : 'Fazer pedido'"
            :disable="!checkout.canSubmit.value"
            :loading="checkout.status.value === 'sending'"
          />
          <p v-if="checkout.disabledReason.value" class="checkout__reason" role="status">
            {{ checkout.disabledReason.value }}
          </p>
        </form>
      </q-page>

      <q-page v-else class="flex flex-center">
        <q-spinner color="primary" size="3em" aria-label="Carregando" />
      </q-page>
    </q-page-container>
  </q-layout>
</template>

<style scoped>
.checkout {
  max-width: 640px;
  margin: 0 auto;
}

.checkout__header {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 8px 0;
}

.checkout__title {
  margin: 0;
  font-size: 1.25rem;
  font-weight: 700;
}

.checkout__form {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px;
}

.checkout__forget,
.checkout__reason {
  margin: 0;
}

.checkout__reason {
  color: var(--ff-color-text-muted);
  text-align: center;
}

.checkout__notice {
  background: var(--ff-color-badge-background);
  color: var(--ff-color-badge-text);
}

.field {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.field__label {
  color: var(--ff-color-text-muted);
}

.field__select {
  padding: 10px 8px;
  border: 1px solid var(--ff-color-border);
  border-radius: 4px;
  background: var(--ff-color-surface);
  color: var(--ff-color-text);
  font: inherit;
}

.group {
  margin: 0;
  padding: 0;
  border: 0;
}

.group legend {
  padding: 0;
  font-weight: 700;
}

.group__error {
  margin: 4px 0 0;
  color: var(--ff-color-soldout-text);
}
</style>
