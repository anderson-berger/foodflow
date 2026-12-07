<script setup lang="ts">
// O conteúdo da sacola: a lista, o subtotal e "Finalizar pedido" (spec 003, 6.6 e 7.1).
import { symRoundedShoppingBag } from '@quasar/extras/material-symbols-rounded';
import { useCartQuantity, useCartStore, type CartItem } from '@foodflow/store-core';
import { nextTick, useTemplateRef } from 'vue';
import UiButton from '../../../ui/UiButton.vue';
import UiEmpty from '../../../ui/UiEmpty.vue';
import UiPrice from '../../../ui/UiPrice.vue';
import { useToast } from '../../../ui/toast';
import CartLine from './CartLine.vue';

const props = defineProps<{ titleId: string }>();
const emit = defineEmits<{ checkout: [] }>();

const cart = useCartStore();
const quantity = useCartQuantity();
const toast = useToast();

const list = useTemplateRef<HTMLElement>('list');
const finish = useTemplateRef<InstanceType<typeof UiButton>>('finish');

async function remove(item: CartItem, index: number) {
  const removed = cart.remove(item.id);
  if (!removed) return;
  toast.show({
    message: `${item.quote.summary} removido`,
    actionLabel: 'Desfazer',
    onAction: () => cart.restore(removed.item, removed.index),
  });
  // O foco não pode ficar no botão que saiu da tela: vai para o próximo "Remover".
  await nextTick();
  if (cart.count === 0) {
    document.getElementById(props.titleId)?.focus();
    return;
  }
  const buttons = list.value?.querySelectorAll<HTMLElement>('button[data-remove]');
  (buttons?.[index] ?? (finish.value?.$el as HTMLElement | undefined))?.focus();
}
</script>

<template>
  <div class="cart-panel">
    <UiEmpty
      v-if="cart.count === 0"
      :icon="symRoundedShoppingBag"
      :level="3"
      title="Sua sacola está vazia"
      text="Escolha uma pizza ou um produto do cardápio."
    />
    <template v-else>
      <ul ref="list" class="cart-panel__list" aria-label="Itens da sacola">
        <CartLine
          v-for="(item, index) in cart.items"
          :key="item.id"
          :item="item"
          :busy="quantity.pending.value.has(item.id)"
          :error="quantity.errors.value[item.id]"
          @quantity="void quantity.change(item.id, $event)"
          @remove="void remove(item, index)"
        />
      </ul>
      <dl class="cart-panel__total">
        <dt>Subtotal</dt>
        <dd><UiPrice :cents="cart.totalCents" /></dd>
      </dl>
      <UiButton ref="finish" block @click="emit('checkout')">Finalizar pedido</UiButton>
    </template>
  </div>
</template>

<style scoped>
.cart-panel {
  display: flex;
  flex-direction: column;
  gap: var(--ff-space-4);
  min-height: 0;
}
.cart-panel__list {
  flex: 1;
  min-height: 0;
  margin: 0;
  padding: 0;
  list-style: none;
  overflow-y: auto;
}
.cart-panel__total {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  margin: 0;
  font-weight: 700;
}
.cart-panel__total dd {
  margin: 0;
}
</style>
