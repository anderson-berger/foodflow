<script setup lang="ts">
import { BRAND } from '@foodflow/contracts';
import { ref } from 'vue';
import { useRouter } from 'vue-router';
import { errorMessage } from '../errors';
import { useSessionStore } from '../stores/session';

const router = useRouter();
const session = useSessionStore();

const drawer = ref(false);
const error = ref<string | null>(null);

async function logout() {
  error.value = null;
  try {
    await session.logout();
    await router.push('/login');
  } catch (err) {
    error.value = `Não foi possível sair. ${errorMessage(err)}`;
  }
}
</script>

<template>
  <q-layout view="hHh lpR fFf">
    <q-header elevated>
      <q-toolbar>
        <q-btn flat round icon="menu" aria-label="Menu" @click="drawer = !drawer" />
        <q-toolbar-title>{{ BRAND.name }}</q-toolbar-title>
        <q-btn flat icon="logout" label="Sair" @click="logout" />
      </q-toolbar>
    </q-header>

    <q-drawer v-model="drawer" show-if-above bordered>
      <q-list>
        <q-item-label header>{{ session.me?.activeTenant?.name }}</q-item-label>
        <q-item v-if="session.can('orders.read')" clickable to="/pedidos">
          <q-item-section avatar><q-icon name="receipt_long" /></q-item-section>
          <q-item-section>Pedidos</q-item-section>
        </q-item>
        <q-item v-if="session.can('units.read')" clickable to="/unidades">
          <q-item-section avatar><q-icon name="store" /></q-item-section>
          <q-item-section>Unidades</q-item-section>
        </q-item>
        <q-item v-if="session.can('catalog.read')" clickable to="/cardapio/pizzas">
          <q-item-section avatar><q-icon name="local_pizza" /></q-item-section>
          <q-item-section>Pizzas</q-item-section>
        </q-item>
        <q-item v-if="session.can('catalog.read')" clickable to="/cardapio/produtos">
          <q-item-section avatar><q-icon name="fastfood" /></q-item-section>
          <q-item-section>Produtos</q-item-section>
        </q-item>
        <q-item v-if="session.can('catalog.read')" clickable to="/cardapio/disponibilidade">
          <q-item-section avatar><q-icon name="event_busy" /></q-item-section>
          <q-item-section>Disponibilidade</q-item-section>
        </q-item>
        <q-item v-if="session.can('catalog.read')" clickable to="/aparencia">
          <q-item-section avatar><q-icon name="palette" /></q-item-section>
          <q-item-section>Aparência</q-item-section>
        </q-item>
        <q-item v-if="session.can('coupons.manage')" clickable to="/cupons">
          <q-item-section avatar><q-icon name="sell" /></q-item-section>
          <q-item-section>Cupons</q-item-section>
        </q-item>
      </q-list>
    </q-drawer>

    <q-page-container>
      <q-banner v-if="error" class="bg-red-1 text-negative" role="alert">{{ error }}</q-banner>
      <!-- A chave recria a tela quando duas rotas usam o mesmo componente. -->
      <router-view :key="$route.path" />
    </q-page-container>
  </q-layout>
</template>
