<script setup lang="ts">
// A faixa do cupom divulgado: o toque guarda o código para o checkout (spec 008, seção 9).
import type { PublicCoupon } from '@foodflow/contracts';
import { couponOffer, useCartStore } from '@foodflow/store-core';
import { computed } from 'vue';

const props = defineProps<{ coupon: PublicCoupon }>();

const cart = useCartStore();
const offer = computed(() => couponOffer(props.coupon));
const saved = computed(() => cart.couponCode === props.coupon.code);

function use() {
  if (!saved.value) cart.setCoupon(props.coupon.code);
}
</script>

<template>
  <button
    type="button"
    class="coupon-banner"
    :aria-label="`Usar o cupom ${coupon.code}: ${offer}`"
    @click="use"
  >
    <span class="coupon-banner__text">
      <strong class="coupon-banner__code">{{ coupon.code }}</strong>
      <span>{{ offer }}</span>
    </span>
    <span v-if="saved" role="status" class="coupon-banner__action">Guardado para o checkout</span>
    <span v-else class="coupon-banner__action">Toque para usar</span>
  </button>
</template>

<style scoped>
.coupon-banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--ff-space-3);
  box-sizing: border-box;
  width: 100%;
  min-height: 44px;
  padding: var(--ff-space-3) var(--ff-space-4);
  border: 0;
  border-radius: var(--ff-radius-md);
  background: var(--ff-paprika-soft);
  color: var(--ff-paprika-strong);
  font: inherit;
  font-size: 14px;
  line-height: 20px;
  text-align: left;
  cursor: pointer;
}

.coupon-banner:focus-visible {
  outline: 3px solid var(--ff-ink);
  outline-offset: 2px;
}

.coupon-banner__text {
  display: flex;
  flex-wrap: wrap;
  gap: var(--ff-space-1) var(--ff-space-2);
}

.coupon-banner__code {
  font-weight: 700;
}

.coupon-banner__action {
  flex: none;
  font-weight: 600;
}
</style>
