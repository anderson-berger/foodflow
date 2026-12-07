<script setup lang="ts">
import type { StaffCoupon } from '@foodflow/contracts';
import { computed, reactive, ref, watch } from 'vue';
import { couponFormError, ruleOf, toCouponForm } from '../coupon-form';
import { couponPhrase } from '../coupon-text';
import type { CouponsState } from '../useCoupons';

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
  { label: 'Percentual (%)', value: 'percent' },
  { label: 'Valor (R$)', value: 'fixed' },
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
  <q-dialog v-model="open">
    <q-card style="width: 560px; max-width: 100%">
      <q-card-section class="text-h6">
        {{ coupon ? `Cupom ${coupon.code}` : 'Novo cupom' }}
      </q-card-section>

      <q-card-section class="q-pt-none">
        <q-banner v-if="formError || error" class="bg-red-1 text-negative q-mb-sm" role="alert">
          {{ formError ?? error }}
        </q-banner>
        <q-form class="column q-gutter-y-sm" @submit.prevent="submit">
          <q-input v-model="form.code" label="Código" />
          <q-option-group v-model="form.kind" :options="kindOptions" type="radio" inline />
          <q-input
            v-model="form.value"
            :label="form.kind === 'percent' ? 'Percentual' : 'Valor do desconto (R$)'"
            inputmode="decimal"
          />
          <q-input v-model="form.minOrder" label="Pedido mínimo (R$)" inputmode="decimal" />
          <q-input v-model="form.startsOn" label="Início" type="date" stack-label />
          <q-input v-model="form.endsOn" label="Fim" type="date" stack-label />
          <q-input v-model="form.maxUses" label="Limite total de usos" inputmode="numeric" />
          <q-input v-model="form.maxUsesPerPhone" label="Limite por telefone" inputmode="numeric" />
          <q-toggle v-model="form.firstOrderOnly" label="Só no primeiro pedido" />
          <q-toggle v-model="form.featured" label="Divulgar na loja" />
          <div class="text-caption text-grey-8">
            Só um cupom fica divulgado: este tira o anterior.
          </div>

          <div v-if="phrase" class="text-body2" data-test="phrase">
            O cliente vai ler: <strong>{{ phrase }}</strong>
          </div>

          <div class="row q-gutter-sm justify-end">
            <q-btn v-close-popup flat label="Fechar" />
            <q-btn type="submit" color="primary" label="Salvar" :disable="saving" />
          </div>
        </q-form>
      </q-card-section>
    </q-card>
  </q-dialog>
</template>
