<script setup lang="ts">
import type { StaffCoupon } from '@foodflow/contracts';
import { useQuasar } from 'quasar';
import { computed, reactive, ref, watch } from 'vue';
import { couponFormError, ruleOf, toCouponForm } from '../coupon-form';
import { couponPhrase } from '../coupon-text';
import FfNotice from '../../../components/ui/FfNotice.vue';
import FfOptionCards from '../../../components/ui/FfOptionCards.vue';
import type { CouponsState } from '../useCoupons';

const $q = useQuasar();
const open = defineModel<boolean>({ required: true });
/** null: o diálogo está criando. */
const props = defineProps<{ state: CouponsState; coupon: StaffCoupon | null }>();
const { saving, error } = props.state;

const form = reactive(toCouponForm());
const formError = ref<string | null>(null);

// O formulário recomeça do gravado ao abrir.
watch(
  open,
  (isOpen) => {
    if (!isOpen) return;
    formError.value = null;
    Object.assign(form, toCouponForm(props.coupon ?? undefined));
  },
  { immediate: true },
);

const phrase = computed(() => {
  const rule = ruleOf(form);
  if (!rule) return '';
  return couponPhrase({
    rule,
    startsOn: form.startsOn || null,
    endsOn: form.endsOn || null,
    firstOrderOnly: form.firstOrderOnly,
  });
});

const kindOptions = [
  { title: 'Percentual (%)', value: 'percent' },
  { title: 'Valor (R$)', value: 'fixed' },
];

async function submit() {
  formError.value = couponFormError(form);
  if (formError.value) return;
  const ok = props.coupon
    ? await props.state.update(props.coupon, form)
    : await props.state.create(form);
  if (ok) open.value = false;
}
</script>

<template>
  <q-dialog v-model="open" :maximized="$q.screen.lt.sm">
    <q-card class="coupon-dialog">
      <q-card-section>
        <h2 class="coupon-dialog__title">{{ coupon ? `Cupom ${coupon.code}` : 'Novo cupom' }}</h2>
      </q-card-section>

      <q-card-section class="coupon-dialog__body">
        <FfNotice v-if="formError || error" tone="error">{{ formError ?? error }}</FfNotice>
        <form id="coupon-form" class="coupon-dialog__body" @submit.prevent="submit">
          <q-input v-model="form.code" outlined stack-label label="Código" hide-bottom-space />
          <FfOptionCards
            v-model="form.kind"
            label="Tipo de desconto"
            show-label
            :options="kindOptions"
          />
          <q-input
            v-model="form.value"
            inputmode="decimal"
            outlined
            stack-label
            :label="form.kind === 'percent' ? 'Percentual' : 'Valor do desconto (R$)'"
            hide-bottom-space
          />
          <q-input
            v-model="form.minOrder"
            inputmode="decimal"
            outlined
            stack-label
            label="Pedido mínimo (R$)"
            hide-bottom-space
          />
          <div class="coupon-dialog__pair">
            <q-input
              v-model="form.startsOn"
              type="date"
              outlined
              stack-label
              label="Início"
              hide-bottom-space
            />
            <q-input
              v-model="form.endsOn"
              type="date"
              outlined
              stack-label
              label="Fim"
              hide-bottom-space
            />
          </div>
          <div class="coupon-dialog__pair">
            <q-input
              v-model="form.maxUses"
              inputmode="numeric"
              outlined
              stack-label
              label="Limite total de usos"
              hide-bottom-space
            />
            <q-input
              v-model="form.maxUsesPerPhone"
              inputmode="numeric"
              outlined
              stack-label
              label="Limite por telefone"
              hide-bottom-space
            />
          </div>
          <q-item tag="label" class="q-px-none">
            <q-item-section>
              <q-item-label class="text-weight-bold">Só no primeiro pedido</q-item-label>
            </q-item-section>
            <q-item-section side>
              <q-toggle
                v-model="form.firstOrderOnly"
                color="primary"
                aria-label="Só no primeiro pedido"
              />
            </q-item-section>
          </q-item>
          <q-item tag="label" class="q-px-none">
            <q-item-section>
              <q-item-label class="text-weight-bold">Divulgar na loja</q-item-label>
              <q-item-label caption>Só um cupom fica divulgado: este tira o anterior.</q-item-label>
            </q-item-section>
            <q-item-section side>
              <q-toggle v-model="form.featured" color="primary" aria-label="Divulgar na loja" />
            </q-item-section>
          </q-item>

          <div v-if="phrase" class="coupon-dialog__phrase" data-test="phrase">
            O cliente vai ler: <strong>{{ phrase }}</strong>
          </div>
        </form>
      </q-card-section>

      <q-card-actions align="right" class="coupon-dialog__actions">
        <q-btn v-close-popup label="Fechar" outline no-caps />
        <q-btn
          type="submit"
          form="coupon-form"
          label="Salvar"
          :loading="saving"
          color="primary"
          unelevated
          no-caps
        />
      </q-card-actions>
    </q-card>
  </q-dialog>
</template>

<style scoped>
.coupon-dialog {
  width: min(560px, 92vw);
  border-radius: var(--ff-radius-card);
}

@media (max-width: 599px) {
  .coupon-dialog {
    display: flex;
    flex-direction: column;
    width: 100%;
    height: 100%;
    border-radius: 0;
  }

  .coupon-dialog > .coupon-dialog__body {
    flex: 1 1 auto;
    overflow-y: auto;
  }
}

.coupon-dialog__title {
  margin: 0;
  font-size: 20px;
  font-weight: 700;
}

.coupon-dialog__body {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.coupon-dialog__pair {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}

.coupon-dialog__phrase {
  font-size: 14px;
  color: var(--ff-text-secondary);
}

.coupon-dialog__actions {
  gap: 8px;
  padding: 8px 16px 20px;
}
</style>
