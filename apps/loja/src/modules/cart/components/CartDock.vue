<script setup lang="ts">
// Onde a sacola mora: barra e sheet no celular, coluna fixa no desktop (spec 003, 7.1).
import { useCartStore } from '@foodflow/store-core';
import { useQuasar } from 'quasar';
import { nextTick, shallowRef, useId, watch } from 'vue';
import { useRouter } from 'vue-router';
import UiCartBar from '../../../ui/UiCartBar.vue';
import UiLayer from '../../../ui/UiLayer.vue';
import CartPanel from './CartPanel.vue';

// No montador do celular o rodapé é a ação principal: a barra do carrinho não aparece.
const { bar = true } = defineProps<{ bar?: boolean }>();

const cart = useCartStore();
const router = useRouter();
const $q = useQuasar();
const titleId = useId();
const open = shallowRef(false);

// Sacola vazia ou tela larga: a sheet não tem o que mostrar.
watch(
  () => cart.count === 0 || !$q.screen.lt.md,
  async (hidden) => {
    if (!hidden) return;
    const wasOpen = open.value;
    open.value = false;
    // A sheet e a barra saíram com o botão que tinha o foco: ele vai para o título da página.
    if (wasOpen && cart.count === 0) {
      await nextTick();
      await layerGone();
      document.querySelector<HTMLElement>('h1')?.focus();
    }
  },
);

/** O voltar do navegador: a entrada da sheet sai do histórico (de forma assíncrona) antes de navegar. */
function layerGone() {
  if ((history.state as { ffLayer?: boolean } | null)?.ffLayer !== true) return Promise.resolve();
  return new Promise<void>((resolve) => {
    const done = () => {
      window.removeEventListener('popstate', done);
      resolve();
    };
    window.addEventListener('popstate', done);
    // Sem popstate, a navegação não pode ficar presa.
    setTimeout(done, 500);
  });
}

async function checkout() {
  if (open.value) {
    open.value = false;
    await nextTick();
    await layerGone();
  }
  await router.push('/checkout');
}
</script>

<template>
  <template v-if="$q.screen.lt.md">
    <template v-if="bar && cart.count > 0">
      <footer class="cart-dock__bar fixed-bottom">
        <UiCartBar :count="cart.count" :total-cents="cart.totalCents" @click="open = true" />
      </footer>
      <UiLayer v-model="open" title="Sua sacola">
        <CartPanel :title-id="titleId" @checkout="checkout" />
      </UiLayer>
    </template>
  </template>
  <aside v-else class="cart-dock" aria-labelledby="cart-title">
    <h2 id="cart-title" class="cart-dock__title" tabindex="-1">Sua sacola</h2>
    <CartPanel class="cart-dock__panel" title-id="cart-title" @checkout="checkout" />
  </aside>
</template>

<style scoped>
.cart-dock__bar {
  z-index: 3;
  box-sizing: border-box;
  padding: var(--ff-space-3) var(--ff-space-4);
  padding-bottom: calc(var(--ff-space-3) + env(safe-area-inset-bottom));
  pointer-events: none;
}
.cart-dock__bar > * {
  pointer-events: auto;
}
.cart-dock {
  position: sticky;
  top: 72px;
  display: flex;
  flex-direction: column;
  gap: var(--ff-space-4);
  box-sizing: border-box;
  max-height: calc(100vh - 96px);
  padding: var(--ff-space-4);
  border: 1px solid var(--ff-line);
  border-radius: var(--ff-radius-lg);
  background: var(--ff-surface);
  color: var(--ff-ink);
}
.cart-dock__panel {
  flex: 1;
}
.cart-dock__title {
  margin: 0;
  font-family: var(--ff-font-display);
  font-size: 24px;
  font-weight: 700;
  line-height: 28px;
}
.cart-dock__title:focus-visible {
  outline: 3px solid var(--ff-ink);
  outline-offset: 2px;
}
</style>
