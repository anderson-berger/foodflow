<script setup lang="ts">
// Provisória (spec 006, loja/checkout): a pedidos/acompanhamento troca esta página pela
// de verdade. Sem ela, o cliente cairia na loja sem confirmação nenhuma.
import { findPlacedOrder } from '@foodflow/store-core';
import { useRoute, useRouter } from 'vue-router';

const route = useRoute();
const router = useRouter();
const order = findPlacedOrder(String(route.params.token));
// Um token que não está no aparelho não é de um pedido daqui.
if (!order) void router.replace('/');
</script>

<template>
  <q-layout view="hhh lpr fFf">
    <q-page-container>
      <q-page v-if="order" class="column flex-center text-center q-pa-lg">
        <h1 class="text-h5 q-mb-md">Pedido #{{ order.number }} recebido</h1>
        <q-btn color="primary" no-caps label="Voltar à loja" to="/" />
      </q-page>
    </q-page-container>
  </q-layout>
</template>
