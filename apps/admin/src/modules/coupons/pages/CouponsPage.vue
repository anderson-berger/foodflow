<script setup lang="ts">
import type { StaffCoupon } from '@foodflow/contracts';
import { onMounted, ref } from 'vue';
import { formatCents } from '../../pizza-catalog/money';
import CouponDialog from '../components/CouponDialog.vue';
import { discountText, SITUATION_LABEL, usesText, validityText } from '../coupon-text';
import { useCoupons } from '../useCoupons';
import PageHeader from '../../../components/PageHeader.vue';
import PageShell from '../../../components/PageShell.vue';
import EmptyState from '../../../components/EmptyState.vue';

const state = useCoupons();
const { coupons, loading, saving, error, load, setActive, archive } = state;

const dialogOpen = ref(false);
const editing = ref<StaffCoupon | null>(null);
const archiving = ref<StaffCoupon | null>(null);
const confirmOpen = ref(false);

function openDialog(coupon: StaffCoupon | null) {
  state.error.value = null;
  editing.value = coupon;
  dialogOpen.value = true;
}

function askArchive(coupon: StaffCoupon) {
  archiving.value = coupon;
  confirmOpen.value = true;
}

async function confirmArchive() {
  if (archiving.value) await archive(archiving.value);
  confirmOpen.value = false;
}

onMounted(load);
</script>

<template>
  <PageShell>
    <PageHeader title="Cupons" description="Descontos com validade e limite de uso.">
      <template v-if="coupons.length > 0" #actions>
        <q-btn color="primary" icon="add" label="Novo cupom" @click="openDialog(null)" />
      </template>
    </PageHeader>

    <q-banner v-if="error && !dialogOpen" class="bg-red-1 text-negative q-mb-md" role="alert">
      {{ error }}
      <template #action>
        <q-btn flat label="Recarregar" @click="load" />
      </template>
    </q-banner>

    <q-linear-progress v-if="loading" indeterminate />
    <EmptyState
      v-else-if="coupons.length === 0 && !error"
      icon="sell"
      title="Crie o seu primeiro cupom"
      text="Um cupom dá um desconto em porcentagem ou em reais, com validade e limite de uso. Você pode divulgar um cupom numa faixa no topo da loja."
    >
      <q-btn color="primary" label="Criar cupom" @click="openDialog(null)" />
    </EmptyState>

    <q-markup-table v-if="coupons.length > 0" flat bordered>
      <thead>
        <tr>
          <th class="text-left">Código</th>
          <th class="text-left">Desconto</th>
          <th class="text-left">Mínimo</th>
          <th class="text-left">Validade</th>
          <th class="text-left">Usos</th>
          <th class="text-left">Situação</th>
          <th class="text-right">Ações</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="coupon in coupons" :key="coupon.id">
          <td>
            {{ coupon.code }}
            <q-badge v-if="coupon.featured" color="primary" class="q-ml-xs">Divulgado</q-badge>
          </td>
          <td>
            {{
              coupon.rule.kind === 'percent'
                ? discountText(coupon.rule)
                : formatCents(coupon.rule.amountCents)
            }}
          </td>
          <td>
            {{ coupon.rule.minOrderCents > 0 ? formatCents(coupon.rule.minOrderCents) : '—' }}
          </td>
          <td>{{ validityText(coupon.startsOn, coupon.endsOn) }}</td>
          <td>{{ usesText(coupon.uses, coupon.maxUses) }}</td>
          <td>
            <q-badge :color="coupon.situation === 'active' ? 'positive' : 'grey'">
              {{ SITUATION_LABEL[coupon.situation] }}
            </q-badge>
          </td>
          <td class="text-right">
            <q-btn
              flat
              size="sm"
              label="Editar"
              :aria-label="`Editar ${coupon.code}`"
              @click="openDialog(coupon)"
            />
            <q-btn
              flat
              size="sm"
              :label="coupon.active ? 'Pausar' : 'Retomar'"
              :aria-label="`${coupon.active ? 'Pausar' : 'Retomar'} ${coupon.code}`"
              :disable="saving"
              @click="setActive(coupon, !coupon.active)"
            />
            <q-btn
              flat
              size="sm"
              color="negative"
              label="Arquivar"
              :aria-label="`Arquivar ${coupon.code}`"
              :disable="saving"
              @click="askArchive(coupon)"
            />
          </td>
        </tr>
      </tbody>
    </q-markup-table>

    <CouponDialog v-model="dialogOpen" :state="state" :coupon="editing" />

    <q-dialog v-model="confirmOpen">
      <q-card style="min-width: 20rem; max-width: 28rem">
        <q-card-section class="text-h6">Arquivar cupom</q-card-section>
        <q-card-section class="q-pt-none">
          Arquivar o cupom {{ archiving?.code }}? Ele some da lista, e o código fica livre para um
          cupom novo. Pedidos antigos não mudam.
        </q-card-section>
        <q-card-actions align="right">
          <q-btn flat label="Voltar" @click="confirmOpen = false" />
          <q-btn flat color="negative" label="Arquivar" :disable="saving" @click="confirmArchive" />
        </q-card-actions>
      </q-card>
    </q-dialog>
  </PageShell>
</template>
