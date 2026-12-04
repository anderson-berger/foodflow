<script setup lang="ts">
import { formatCents } from '../../pizza-catalog/money';
import type { OrderCardView } from '../order-board';

defineProps<{ view: OrderCardView }>();
const emit = defineEmits<{ open: [] }>();
</script>

<template>
  <q-card
    flat
    bordered
    v-ripple
    role="button"
    tabindex="0"
    class="q-mb-sm cursor-pointer"
    @click="emit('open')"
    @keydown.enter="emit('open')"
  >
    <q-card-section class="q-pa-sm">
      <div class="row items-baseline justify-between">
        <span class="text-h5 text-weight-bold">#{{ view.number }}</span>
        <span class="text-caption text-grey-8">há {{ view.minutes }} min</span>
      </div>
      <div>{{ view.firstName }} · {{ view.place }}</div>
      <div class="row items-center justify-between">
        <span class="text-weight-medium">{{ formatCents(view.totalCents) }}</span>
        <span class="text-caption">{{ view.payment }}</span>
      </div>
      <q-badge v-if="view.pixPending" color="orange" class="q-mt-xs q-mr-xs">Pix pendente</q-badge>
      <q-badge v-if="view.cancelInMinutes !== null" color="red" class="q-mt-xs">
        cancela em {{ view.cancelInMinutes }} min
      </q-badge>
    </q-card-section>
  </q-card>
</template>
