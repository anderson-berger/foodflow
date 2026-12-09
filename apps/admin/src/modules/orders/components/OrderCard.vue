<script setup lang="ts">
import FfTag from '../../../components/ui/FfTag.vue';
import { formatCents } from '../../pizza-catalog/money';
import type { OrderCardView } from '../order-board';
import { elapsedText } from '../elapsed-text';

defineProps<{ view: OrderCardView }>();
const emit = defineEmits<{ open: [] }>();
</script>

<template>
  <div
    v-ripple
    role="button"
    tabindex="0"
    class="order-card"
    @click="emit('open')"
    @keydown.enter="emit('open')"
  >
    <div class="order-card__top">
      <span class="order-card__number">#{{ view.number }}</span>
      <span class="order-card__total">{{ formatCents(view.totalCents) }}</span>
    </div>
    <div class="order-card__client">{{ view.firstName }}</div>
    <div class="order-card__tags">
      <FfTag tone="neutral" :label="view.place" />
      <FfTag tone="neutral" :label="elapsedText(view.minutes)" />
      <FfTag v-if="view.pixPending" tone="attention" label="Pix pendente" />
      <FfTag
        v-if="view.cancelInMinutes !== null"
        tone="attention"
        :label="`cancela em ${view.cancelInMinutes} min`"
      />
    </div>
    <div class="order-card__payment">{{ view.payment }}</div>
  </div>
</template>

<style scoped>
.order-card {
  margin-bottom: 12px;
  padding: 16px 18px;
  cursor: pointer;
  background: var(--ff-surface);
  border-radius: var(--ff-radius-option);
  box-shadow: var(--ff-shadow-card);
}

.order-card:focus-visible {
  outline: 2px solid var(--ff-primary);
  outline-offset: 2px;
}

.order-card__top {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
}

.order-card__number {
  font-family: var(--ff-font-display);
  font-size: 24px;
  font-weight: 700;
}

.order-card__total {
  font-size: 17px;
  font-weight: 700;
}

.order-card__client {
  margin-top: 2px;
  font-size: 15px;
  color: var(--ff-text);
}

.order-card__tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 10px;
}

.order-card__payment {
  margin-top: 8px;
  font-size: 13px;
  color: var(--ff-text-3);
}
</style>
