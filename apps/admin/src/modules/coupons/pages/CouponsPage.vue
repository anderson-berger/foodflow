<script setup lang="ts">
import type { StaffCoupon } from '@foodflow/contracts';
import { useQuasar } from 'quasar';
import { formatCents } from '../../menu/money';
import { computed, onMounted, ref } from 'vue';
import CouponDialog from '../components/CouponDialog.vue';
import {
  couponRowText,
  discountCell,
  SITUATION_LABEL,
  usesText,
  validityText,
} from '../coupon-text';
import { useCoupons } from '../useCoupons';
import PageHeader from '../../../components/PageHeader.vue';
import PageShell from '../../../components/PageShell.vue';
import EmptyState from '../../../components/EmptyState.vue';
import FfCard from '../../../components/ui/FfCard.vue';
import FfListRow from '../../../components/ui/FfListRow.vue';
import FfNotice from '../../../components/ui/FfNotice.vue';
import FfTag from '../../../components/ui/FfTag.vue';

const $q = useQuasar();
const wide = computed(() => $q.screen.gt.sm);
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
    <PageHeader
      title="Promoções"
      description="Descontos que o cliente aplica no checkout com um código."
    >
      <template v-if="coupons.length > 0" #actions>
        <q-btn
          class="ff-btn"
          icon="add"
          label="Novo cupom"
          @click="openDialog(null)"
          color="primary"
          unelevated
          no-caps
        />
      </template>
    </PageHeader>

    <FfNotice v-if="error && !dialogOpen" tone="error">
      {{ error }}
      <template #action>
        <q-btn class="ff-btn" label="Recarregar" @click="load" flat no-caps dense />
      </template>
    </FfNotice>

    <q-linear-progress v-if="loading" indeterminate />
    <EmptyState
      v-else-if="coupons.length === 0 && !error"
      icon="sell"
      title="Crie o seu primeiro cupom"
      text="Um cupom dá um desconto em porcentagem ou em reais, com validade e limite de uso. Você pode divulgar um cupom numa faixa no topo da loja."
    >
      <q-btn
        class="ff-btn"
        label="Criar cupom"
        @click="openDialog(null)"
        color="primary"
        unelevated
        no-caps
      />
    </EmptyState>

    <FfCard v-if="coupons.length > 0 && wide" flush>
      <table class="coupons__table">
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
              <span class="coupons__code">{{ coupon.code }}</span>
              <FfTag v-if="coupon.featured" tone="primary" label="Divulgado" class="q-ml-sm" />
            </td>
            <td>{{ discountCell(coupon.rule) }}</td>
            <td>
              {{ coupon.rule.minOrderCents > 0 ? formatCents(coupon.rule.minOrderCents) : '—' }}
            </td>
            <td>{{ validityText(coupon.startsOn, coupon.endsOn) }}</td>
            <td>{{ usesText(coupon.uses, coupon.maxUses) }}</td>
            <td>
              <FfTag
                :tone="coupon.situation === 'active' ? 'success' : 'neutral'"
                :label="SITUATION_LABEL[coupon.situation]"
              />
            </td>
            <td class="text-right coupons__actions">
              <q-btn
                class="ff-btn"
                label="Editar"
                :aria-label="`Editar ${coupon.code}`"
                @click="openDialog(coupon)"
                flat
                no-caps
                dense
              />
              <q-btn
                class="ff-btn"
                :label="coupon.active ? 'Pausar' : 'Retomar'"
                :aria-label="`${coupon.active ? 'Pausar' : 'Retomar'} ${coupon.code}`"
                :disable="saving"
                @click="setActive(coupon, !coupon.active)"
                flat
                no-caps
                dense
              />
              <q-btn
                class="ff-btn coupons__archive"
                label="Arquivar"
                :aria-label="`Arquivar ${coupon.code}`"
                :disable="saving"
                @click="askArchive(coupon)"
                flat
                no-caps
                dense
              />
            </td>
          </tr>
        </tbody>
      </table>
    </FfCard>

    <FfCard v-else-if="coupons.length > 0" flush>
      <FfListRow
        v-for="coupon in coupons"
        :key="coupon.id"
        :title="coupon.code"
        :subtitle="couponRowText(coupon)"
        icon="sell"
      >
        <template #meta>
          <FfTag v-if="coupon.featured" tone="primary" label="Divulgado" />
          <FfTag
            :tone="coupon.situation === 'active' ? 'success' : 'neutral'"
            :label="SITUATION_LABEL[coupon.situation]"
          />
          <q-btn
            class="ff-btn"
            icon="more_vert"
            :aria-label="`Ações do cupom ${coupon.code}`"
            flat
            no-caps
            round
          >
            <q-menu auto-close anchor="bottom right" self="top right">
              <q-list style="min-width: 160px">
                <q-item clickable @click="openDialog(coupon)">
                  <q-item-section>Editar</q-item-section>
                </q-item>
                <q-item clickable :disable="saving" @click="setActive(coupon, !coupon.active)">
                  <q-item-section>{{ coupon.active ? 'Pausar' : 'Retomar' }}</q-item-section>
                </q-item>
                <q-item
                  clickable
                  :disable="saving"
                  class="coupons__archive"
                  @click="askArchive(coupon)"
                >
                  <q-item-section>Arquivar</q-item-section>
                </q-item>
              </q-list>
            </q-menu>
          </q-btn>
        </template>
      </FfListRow>
    </FfCard>

    <CouponDialog v-model="dialogOpen" :state="state" :coupon="editing" />

    <q-dialog v-model="confirmOpen">
      <q-card class="confirm-card">
        <q-card-section>
          <h2 class="confirm-card__title">Arquivar cupom</h2>
        </q-card-section>
        <q-card-section class="q-pt-none">
          Arquivar o cupom {{ archiving?.code }}? Ele some da lista, e o código fica livre para um
          cupom novo. Pedidos antigos não mudam.
        </q-card-section>
        <q-card-actions align="right" class="confirm-card__actions">
          <q-btn class="ff-btn" label="Voltar" @click="confirmOpen = false" outline no-caps />
          <q-btn
            class="ff-btn"
            label="Arquivar"
            :disable="saving"
            @click="confirmArchive"
            flat
            no-caps
            color="negative"
          />
        </q-card-actions>
      </q-card>
    </q-dialog>
  </PageShell>
</template>

<style scoped>
.coupons__table {
  width: 100%;
  border-collapse: collapse;
}

.coupons__table th {
  padding: 14px 16px;
  font-size: 13px;
  font-weight: 600;
  color: var(--ff-text-secondary);
}

.coupons__table td {
  padding: 12px 16px;
  border-top: 1px solid var(--ff-divider);
}

.coupons__table th:first-child,
.coupons__table td:first-child {
  padding-left: 28px;
}

.coupons__table th:last-child,
.coupons__table td:last-child {
  padding-right: 20px;
}

.coupons__code {
  font-weight: 700;
}

.coupons__actions {
  white-space: nowrap;
}

.coupons__archive {
  color: var(--ff-error);
}

.confirm-card {
  width: min(440px, 92vw);
  border-radius: var(--ff-radius-card);
}

.confirm-card__title {
  margin: 0;
  font-size: 20px;
  font-weight: 700;
}

.confirm-card__actions {
  gap: 8px;
  padding: 8px 16px 20px;
}
</style>
