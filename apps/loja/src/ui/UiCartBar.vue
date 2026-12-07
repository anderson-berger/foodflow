<script setup lang="ts">
// Barra do carrinho: itens, rótulo e total (spec 003, 6.4).
import { formatCents } from '@foodflow/store-core';
import { computed, nextTick, onMounted, ref, useTemplateRef, watch } from 'vue';

const props = withDefaults(defineProps<{ count: number; totalCents: number; label?: string }>(), {
  label: 'Ver carrinho',
});
const emit = defineEmits<{ click: [event: MouseEvent] }>();

const total = computed(() => formatCents(props.totalCents));
const name = computed(
  () => `${props.label}, ${props.count} ${props.count === 1 ? 'item' : 'itens'}, ${total.value}`,
);

// Sobe 8 px ao aparecer e quando o count aumenta. Recoloca a classe para reiniciar a animação.
const button = useTemplateRef<HTMLElement>('button');
const bump = ref(false);
async function play() {
  bump.value = false;
  await nextTick();
  void button.value?.offsetWidth;
  bump.value = true;
}
onMounted(() => {
  if (props.count > 0) void play();
});
watch(
  () => props.count,
  (now, before) => {
    if (now > before) void play();
  },
);
</script>

<template>
  <button
    v-if="count > 0"
    ref="button"
    type="button"
    class="ui-cart"
    :class="{ 'ui-cart--bump': bump }"
    :aria-label="name"
    @click="emit('click', $event)"
    @animationend="bump = false"
  >
    <span class="ui-cart__left">
      <span class="ui-cart__count">{{ count }}</span>
      <span>{{ label }}</span>
    </span>
    <span class="ui-cart__total">{{ total }}</span>
  </button>
</template>

<style scoped>
.ui-cart {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  height: 56px;
  padding: 0 var(--ff-space-4);
  border: 0;
  border-radius: var(--ff-radius-md);
  background: var(--ff-primary);
  box-shadow: var(--ff-shadow-lg);
  color: var(--ff-on-primary);
  font: inherit;
  font-size: 16px;
  font-weight: 700;
  cursor: pointer;
}
.ui-cart--bump {
  animation: ui-cart-bump var(--ff-duration-layer) ease-out;
}
.ui-cart__left {
  display: inline-flex;
  align-items: center;
  gap: var(--ff-space-3);
}
.ui-cart__count {
  min-width: 28px;
  padding: 2px var(--ff-space-2);
  border-radius: var(--ff-radius-xs);
  background: var(--ff-surface);
  color: var(--ff-primary);
  text-align: center;
  font-variant-numeric: tabular-nums;
}
.ui-cart__total {
  font-variant-numeric: tabular-nums;
}
@keyframes ui-cart-bump {
  50% {
    transform: translateY(-8px);
  }
}
@media (prefers-reduced-motion: reduce) {
  .ui-cart,
  .ui-cart--bump {
    animation: none;
  }
}
</style>
