<script setup lang="ts">
import { symRoundedClose } from '@quasar/extras/material-symbols-rounded';
// A barra do carrinho e a lista dos itens (spec 001, 001c, item 1). Precisa estar num
// q-layout: o q-footer reserva o espaço, e a barra não cobre o fim da página.
import { shallowRef } from 'vue';
import { useRouter } from 'vue-router';
import { formatCents, useCartStore } from '@foodflow/store-core';

const cart = useCartStore();
const router = useRouter();
const open = shallowRef(false);

function remove(id: string) {
  cart.remove(id);
  // Sem isto, a lista reabriria sozinha quando o próximo item entrasse.
  if (cart.count === 0) open.value = false;
}

function checkout() {
  open.value = false;
  void router.push('/checkout');
}
</script>

<template>
  <q-footer v-if="cart.count > 0" class="cart-bar">
    <button type="button" class="cart-bar__button" @click="open = true">
      <span class="cart-bar__count">{{ cart.count }}</span>
      <span class="cart-bar__label">Ver carrinho</span>
      <span class="cart-bar__total">{{ formatCents(cart.totalCents) }}</span>
    </button>

    <q-dialog v-model="open" position="bottom">
      <q-card class="cart">
        <q-card-section class="row items-center justify-between no-wrap">
          <h2 class="cart__title">Seu carrinho</h2>
          <q-btn v-close-popup flat round dense :icon="symRoundedClose" aria-label="Fechar" />
        </q-card-section>
        <ul class="cart__list">
          <li v-for="item in cart.items" :key="item.id" class="cart__item">
            <div class="cart__text">
              <p class="cart__summary">{{ item.quote.summary }}</p>
              <p v-if="item.kind === 'pizza'" class="cart__size">{{ item.sizeName }}</p>
            </div>
            <div class="cart__side">
              <span>{{ formatCents(item.quote.totalCents) }}</span>
              <q-btn flat dense no-caps color="primary" label="Remover" @click="remove(item.id)" />
            </div>
          </li>
        </ul>
        <q-card-section>
          <q-btn
            class="full-width"
            unelevated
            no-caps
            color="primary"
            size="lg"
            label="Finalizar pedido"
            @click="checkout"
          />
        </q-card-section>
      </q-card>
    </q-dialog>
  </q-footer>
</template>

<style scoped>
.cart-bar {
  padding: 12px 16px;
  background: var(--ff-color-dark);
  color: var(--ff-color-on-dark);
}

.cart-bar__button {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  max-width: 608px;
  margin: 0 auto;
  padding: 0;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  font-weight: 500;
  cursor: pointer;
}

.cart-bar__count {
  min-width: 28px;
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--ff-color-primary);
  color: var(--ff-color-on-primary);
}

.cart-bar__label {
  flex: 1;
  text-align: left;
}

.cart {
  width: 100%;
  max-width: 640px;
}

.cart__title {
  margin: 0;
  font-size: 1.15rem;
  font-weight: 700;
  line-height: 1.4;
}

.cart__list {
  margin: 0;
  padding: 0 16px;
  list-style: none;
}

.cart__item {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 0;
  border-top: 1px solid var(--ff-color-border);
}

.cart__text {
  min-width: 0;
  overflow-wrap: anywhere;
}

.cart__summary {
  margin: 0;
  font-weight: 500;
}

.cart__size {
  margin: 0;
  color: var(--ff-color-text-muted);
}

.cart__side {
  display: flex;
  flex: 0 0 auto;
  flex-direction: column;
  align-items: flex-end;
}
</style>
