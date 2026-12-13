<script setup lang="ts">
import { symRoundedArrowBack, symRoundedError } from '@quasar/extras/material-symbols-rounded';
// O checkout no Balcão (spec 003, 7.2). As regras são do useCheckout; aqui só se desenha.
import { QIcon } from 'quasar';
import { computed, onMounted, useTemplateRef, watch } from 'vue';
import { useRouter } from 'vue-router';
import {
  formatCents,
  maskPhone,
  useCartStore,
  useCheckout,
  useStorefrontStore,
} from '@foodflow/store-core';
import StoreNotFoundPage from '../../../pages/StoreNotFoundPage.vue';
import UiAlert from '../../../ui/UiAlert.vue';
import UiButton from '../../../ui/UiButton.vue';
import UiChoice from '../../../ui/UiChoice.vue';
import UiField from '../../../ui/UiField.vue';
import UiIconButton from '../../../ui/UiIconButton.vue';
import UiSegmented from '../../../ui/UiSegmented.vue';
import UiTextArea from '../../../ui/UiTextArea.vue';
import ClosedBanner from '../../store/components/ClosedBanner.vue';
import CouponField from '../components/CouponField.vue';
import OrderSummary from '../components/OrderSummary.vue';

const router = useRouter();
const storefront = useStorefrontStore();
const cart = useCartStore();
const checkout = useCheckout();
const { form, errors } = checkout;

const FULFILLMENT_LABELS = { delivery: 'Entrega', pickup: 'Retirada' };
/** Acima disto a lista de bairros rola numa caixa e o escolhido aparece acima dela. */
const MANY_NEIGHBORHOODS = 8;

const neighborhoods = computed(() => {
  const delivery = checkout.unit.value?.delivery;
  return delivery?.mode === 'neighborhoods' ? delivery.neighborhoods : [];
});
const fee = (cents: number) => (cents === 0 ? 'Grátis' : formatCents(cents));
const chosenNeighborhood = computed(() => {
  const chosen = neighborhoods.value.find((n) => n.id === form.neighborhoodId);
  return chosen ? `Bairro: ${chosen.name} · ${fee(chosen.feeCents)}` : '';
});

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

const formEl = useTemplateRef<HTMLFormElement>('formEl');
const cepProblem = computed(() => {
  if (checkout.cepStatus.value === 'not_found') {
    return 'Não achamos esse CEP. Confira os números ou preencha o endereço abaixo.';
  }
  if (checkout.cepStatus.value === 'unavailable') {
    return 'Não foi possível buscar o CEP agora. Preencha o endereço abaixo.';
  }
  return '';
});

/** Com o endereço preenchido pelo CEP, falta só o número: o foco vai para ele. */
async function onPostalCode(value: string) {
  if (await checkout.setPostalCode(value)) {
    formEl.value?.querySelector<HTMLInputElement>('input[name="number"]')?.focus();
  }
}

/** Ao sair de Rua, Número ou Cidade, o servidor acha o bairro pelo ponto (só com o endereço completo). */
function onAddressFocusout(event: FocusEvent) {
  const name = (event.target as HTMLInputElement | null)?.name;
  if (name === 'street' || name === 'number' || name === 'city') void checkout.locateArea();
}

async function submit() {
  const token = await checkout.submit();
  if (token) await router.push({ path: '/pedido', hash: `#${token}` });
}
</script>

<template>
  <StoreNotFoundPage v-if="storefront.status === 'not-found'" />

  <main v-else-if="storefront.status === 'error'" class="checkout__state">
    <div role="alert">
      <p>Não foi possível carregar a loja.</p>
      <UiButton @click="checkout.open">Tentar de novo</UiButton>
    </div>
  </main>

  <main v-else-if="storefront.status === 'ready' && checkout.unit.value" class="checkout">
    <header class="checkout__header">
      <UiIconButton :icon="symRoundedArrowBack" label="Voltar" @click="router.push('/')" />
      <h1 class="checkout__title">Finalizar pedido</h1>
    </header>
    <ClosedBanner v-if="!checkout.unit.value.status.open" class="checkout__closed" />

    <div class="checkout__grid">
      <form ref="formEl" class="checkout__form" novalidate @submit.prevent="submit">
        <section class="checkout__section" aria-labelledby="who-title">
          <h2 id="who-title" class="checkout__heading">Seus dados</h2>
          <label v-if="checkout.hasUnitChoice.value" class="unit">
            <span class="unit__label">Unidade</span>
            <select
              class="unit__select"
              name="unit"
              :value="checkout.unit.value.id"
              @change="checkout.selectUnit(($event.target as HTMLSelectElement).value)"
            >
              <option v-for="unit in checkout.openUnits.value" :key="unit.id" :value="unit.id">
                {{ unit.name }}
              </option>
            </select>
          </label>
          <UiField
            v-model="form.name"
            name="name"
            label="Nome"
            autocomplete="name"
            :error="errors.name ?? ''"
          />
          <UiField
            :model-value="form.phone"
            name="phone"
            label="Telefone"
            type="tel"
            autocomplete="tel"
            :error="errors.phone ?? ''"
            @update:model-value="form.phone = maskPhone($event)"
          />
          <div v-if="checkout.hasSavedCustomer.value" class="checkout__forget">
            <UiButton variant="tertiary" @click="checkout.forgetMe">Não sou eu</UiButton>
          </div>
        </section>

        <section class="checkout__section" aria-labelledby="how-title">
          <h2 id="how-title" class="checkout__heading">Entrega</h2>
          <UiSegmented
            v-if="checkout.fulfillments.value.length > 1"
            :model-value="form.fulfillment ?? ''"
            label="Como receber"
            :options="
              checkout.fulfillments.value.map((value) => ({
                value,
                label: FULFILLMENT_LABELS[value],
              }))
            "
            @update:model-value="form.fulfillment = $event as 'delivery' | 'pickup'"
          />
          <p v-else-if="checkout.fulfillments.value[0]" class="checkout__only">
            {{ FULFILLMENT_LABELS[checkout.fulfillments.value[0]] }}
          </p>
          <p v-if="errors.fulfillment" class="checkout__error" role="alert">
            <QIcon :name="symRoundedError" size="18px" aria-hidden="true" />
            <span>{{ errors.fulfillment }}</span>
          </p>

          <template v-if="form.fulfillment === 'delivery'">
            <div class="address" @focusout="onAddressFocusout">
              <template v-if="!checkout.cepManual.value">
                <UiField
                  :model-value="form.postalCode"
                  name="postalCode"
                  label="CEP"
                  inputmode="numeric"
                  autocomplete="postal-code"
                  placeholder="00000-000"
                  :error="errors.postalCode ?? ''"
                  :hint="checkout.cepStatus.value === 'searching' ? 'Buscando o endereço...' : ''"
                  @update:model-value="onPostalCode"
                />
                <div class="checkout__forget">
                  <UiButton variant="tertiary" @click="checkout.setCepManual(true)">
                    Não sei o CEP
                  </UiButton>
                </div>
              </template>
              <div v-else class="checkout__forget">
                <UiButton variant="tertiary" @click="checkout.setCepManual(false)">
                  Informar o CEP
                </UiButton>
              </div>
              <UiAlert v-if="cepProblem" kind="info">{{ cepProblem }}</UiAlert>
              <UiField
                v-model="form.street"
                name="street"
                label="Rua"
                autocomplete="address-line1"
                :error="errors.street ?? ''"
              />
              <div class="address__row address__row--number">
                <UiField
                  v-model="form.number"
                  name="number"
                  label="Número"
                  :maxlength="20"
                  :error="errors.number ?? ''"
                />
                <UiField
                  v-model="form.complement"
                  name="complement"
                  label="Complemento (opcional)"
                  :maxlength="80"
                  :error="errors.complement ?? ''"
                />
              </div>
              <UiField
                v-model="form.district"
                name="district"
                label="Bairro"
                :error="errors.district ?? ''"
              />
              <div class="address__row address__row--city">
                <UiField
                  v-model="form.city"
                  name="city"
                  label="Cidade"
                  autocomplete="address-level2"
                  :error="errors.city ?? ''"
                />
                <UiField
                  v-model="form.state"
                  name="state"
                  label="UF"
                  :maxlength="2"
                  autocomplete="address-level1"
                  :error="errors.state ?? ''"
                />
              </div>
            </div>
            <div v-if="neighborhoods.length" class="neighborhoods">
              <p class="neighborhoods__title">Área de entrega</p>
              <p
                v-if="checkout.areaHint.value?.kind === 'by_address'"
                class="neighborhoods__hint neighborhoods__hint--ok"
                role="status"
              >
                Pelo seu endereço
              </p>
              <p
                v-else-if="checkout.areaHint.value?.kind === 'outside'"
                class="neighborhoods__hint neighborhoods__hint--warn"
                role="status"
              >
                Seu endereço parece fora da área de entrega. Confira o bairro.
              </p>
              <p
                v-else-if="checkout.areaHint.value?.kind === 'suggested'"
                class="neighborhoods__hint neighborhoods__hint--ok"
                role="status"
              >
                Sugerido pelo seu CEP
              </p>
              <p
                v-else-if="checkout.areaHint.value?.kind === 'unmatched'"
                class="neighborhoods__hint neighborhoods__hint--warn"
                role="status"
              >
                O CEP diz <strong>{{ checkout.areaHint.value.district }}</strong>, que não está na
                lista. Escolha o seu bairro.
              </p>
              <template v-if="neighborhoods.length > MANY_NEIGHBORHOODS">
                <p v-if="chosenNeighborhood" class="neighborhoods__chosen">
                  {{ chosenNeighborhood }}
                </p>
              </template>
              <div
                class="neighborhoods__list"
                :class="{
                  'neighborhoods__list--scroll': neighborhoods.length > MANY_NEIGHBORHOODS,
                }"
              >
                <UiChoice
                  v-for="n in neighborhoods"
                  :key="n.id"
                  type="radio"
                  name="neighborhood"
                  :value="n.id"
                  :label="n.name"
                  :price="fee(n.feeCents)"
                  :checked="form.neighborhoodId === n.id"
                  @change="form.neighborhoodId = n.id"
                />
              </div>
              <p v-if="errors.neighborhoodId" class="checkout__error" role="alert">
                <QIcon :name="symRoundedError" size="18px" aria-hidden="true" />
                <span>{{ errors.neighborhoodId }}</span>
              </p>
            </div>
          </template>
        </section>

        <section class="checkout__section" aria-labelledby="pay-title">
          <h2 id="pay-title" class="checkout__heading">Pagamento</h2>
          <div class="checkout__choices">
            <UiChoice
              v-for="payment in checkout.payments.value"
              :key="payment.value"
              type="radio"
              name="paymentMethod"
              :value="payment.value"
              :label="payment.label"
              :checked="form.paymentMethod === payment.value"
              @change="form.paymentMethod = payment.value"
            />
          </div>
          <p v-if="errors.paymentMethod" class="checkout__error" role="alert">
            <QIcon :name="symRoundedError" size="18px" aria-hidden="true" />
            <span>{{ errors.paymentMethod }}</span>
          </p>
          <template v-if="form.paymentMethod === 'cash'">
            <UiField
              v-if="!form.noChange"
              v-model="form.changeFor"
              name="changeFor"
              label="Troco para"
              inputmode="decimal"
              hint="Em reais, como 100 ou 100,00"
              :error="errors.changeFor ?? ''"
            />
            <UiChoice
              type="checkbox"
              name="noChange"
              label="Não preciso de troco"
              :checked="form.noChange"
              @change="form.noChange = ($event.target as HTMLInputElement).checked"
            />
          </template>
        </section>

        <UiTextArea
          v-model="form.notes"
          name="notes"
          label="Observação"
          :maxlength="280"
          :error="errors.notes ?? ''"
        />

        <UiAlert v-if="checkout.notice.value" kind="info">{{ checkout.notice.value }}</UiAlert>
        <UiAlert v-if="checkout.message.value" kind="error">{{ checkout.message.value }}</UiAlert>
        <UiAlert v-if="errors.items" kind="error">{{ errors.items }}</UiAlert>

        <div class="checkout__footer">
          <UiButton
            type="submit"
            block
            :disabled="!checkout.canSubmit.value"
            :loading="checkout.status.value === 'sending'"
          >
            {{ checkout.notice.value ? 'Confirmar pedido' : 'Fazer pedido' }}
            <span class="checkout__total">· {{ formatCents(checkout.totalCents.value) }}</span>
          </UiButton>
          <p v-if="checkout.disabledReason.value" class="checkout__reason" role="status">
            {{ checkout.disabledReason.value }}
          </p>
        </div>
      </form>

      <OrderSummary
        class="checkout__summary"
        :items="cart.items"
        :item-errors="checkout.itemErrors.value"
        :subtotal-cents="checkout.subtotalCents.value"
        :fee-cents="checkout.feeCents.value"
        :discount-cents="checkout.discountCents.value"
        :coupon-code="checkout.coupon.value?.code ?? null"
        :total-cents="checkout.totalCents.value"
        :minutes="checkout.minutes.value"
        @remove="checkout.removeItem"
      >
        <CouponField
          v-model="checkout.couponInput.value"
          :code="checkout.coupon.value?.code ?? null"
          :error="checkout.couponError.value"
          :checking="checkout.couponStatus.value === 'checking'"
          @apply="checkout.applyCoupon()"
          @remove="checkout.removeCoupon"
        />
      </OrderSummary>
    </div>
  </main>

  <main v-else class="checkout__state">
    <p role="status" aria-busy="true">Carregando</p>
  </main>
</template>

<style scoped>
.checkout {
  max-width: 1200px;
  margin: 0 auto;
}

.checkout__state {
  box-sizing: border-box;
  max-width: 480px;
  margin: 0 auto;
  padding: var(--ff-space-7) var(--ff-space-4) 0;
  text-align: center;
}

.checkout__header {
  display: flex;
  align-items: center;
  gap: var(--ff-space-2);
  padding: var(--ff-space-2) var(--ff-space-4);
}

.checkout__title {
  margin: 0;
  font-family: var(--ff-font-display);
  font-size: 22px;
  font-weight: 700;
  line-height: 28px;
}

.checkout__closed {
  margin: var(--ff-space-2) var(--ff-space-4) 0;
}

.checkout__grid {
  display: grid;
  gap: var(--ff-space-5);
  padding: var(--ff-space-4);
  /* Espaço para o rodapé fixo do celular. */
  padding-bottom: 160px;
}

.checkout__form {
  display: grid;
  align-content: start;
  gap: var(--ff-space-5);
  min-width: 0;
}

.checkout__section {
  display: grid;
  gap: var(--ff-space-3);
}

.checkout__heading {
  margin: 0;
  font-family: var(--ff-font-display);
  font-size: 20px;
  font-weight: 700;
  line-height: 24px;
}

.checkout__forget {
  justify-self: start;
}

.checkout__only {
  margin: 0;
  font-weight: 700;
}

.checkout__choices,
.neighborhoods__list {
  display: grid;
  gap: var(--ff-space-2);
}

.neighborhoods {
  display: grid;
  gap: var(--ff-space-2);
}

.neighborhoods__title {
  margin: 0;
  font-size: 14px;
  font-weight: 500;
}

.address {
  display: grid;
  gap: var(--ff-space-3);
}

.address__row {
  display: grid;
  gap: var(--ff-space-3);
}

.address__row--number {
  grid-template-columns: 1fr 2fr;
}

.address__row--city {
  grid-template-columns: 1fr 88px;
}

.neighborhoods__hint {
  margin: 0;
  padding: var(--ff-space-2) var(--ff-space-3);
  border-radius: var(--ff-radius-md);
  font-size: 14px;
  line-height: 20px;
}

.neighborhoods__hint--ok {
  background: var(--ff-success-soft);
  color: var(--ff-success);
}

.neighborhoods__hint--warn {
  background: var(--ff-error-soft);
  color: var(--ff-error);
}

.neighborhoods__chosen {
  margin: 0;
  font-weight: 700;
}

.neighborhoods__list--scroll {
  max-height: 336px;
  padding: var(--ff-space-1);
  overflow-y: auto;
}

.checkout__error {
  display: flex;
  align-items: center;
  gap: var(--ff-space-1);
  margin: 0;
  font-size: 14px;
  color: var(--ff-error);
}

.unit {
  display: grid;
  gap: var(--ff-space-1);
}

.unit__label {
  font-size: 14px;
  font-weight: 500;
}

.unit__select {
  box-sizing: border-box;
  width: 100%;
  height: 48px;
  padding: 0 var(--ff-space-3);
  border: 1px solid var(--ff-field-border);
  border-radius: var(--ff-radius-md);
  background: var(--ff-surface);
  color: var(--ff-ink);
  font: inherit;
  font-size: 16px;
}

.unit__select:focus {
  border: 2px solid var(--ff-primary);
  padding: 0 calc(var(--ff-space-3) - 1px);
}

/* Celular: o botão de pedir fica num rodapé fixo, com o total dentro dele. */
.checkout__footer {
  position: fixed;
  right: 0;
  bottom: 0;
  left: 0;
  z-index: 3;
  box-sizing: border-box;
  display: grid;
  gap: var(--ff-space-2);
  padding: var(--ff-space-3) var(--ff-space-4);
  padding-bottom: calc(var(--ff-space-3) + env(safe-area-inset-bottom));
  border-top: 1px solid var(--ff-line);
  background: var(--ff-surface);
}

.checkout__reason {
  margin: 0;
  color: var(--ff-ink-2);
  font-size: 14px;
  line-height: 20px;
  text-align: center;
}

.checkout__total {
  font-variant-numeric: tabular-nums;
}

@media (min-width: 1024px) {
  .checkout__header {
    padding: var(--ff-space-3) var(--ff-space-6);
  }

  .checkout__closed {
    margin: var(--ff-space-2) var(--ff-space-6) 0;
  }

  .checkout__grid {
    grid-template-columns: 1fr 400px;
    gap: var(--ff-space-6);
    align-items: start;
    padding: var(--ff-space-5) var(--ff-space-6);
  }

  .checkout__summary {
    position: sticky;
    top: 24px;
  }

  .checkout__footer {
    position: static;
    padding: 0;
    border-top: 0;
    background: none;
  }

  .checkout__total {
    display: none;
  }
}
</style>
