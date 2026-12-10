<script setup lang="ts">
import { BRAND } from '@foodflow/contracts';
import { ref } from 'vue';
import { useRouter } from 'vue-router';
import { errorMessage } from '../errors';
import { useSessionStore } from '../stores/session';

const router = useRouter();
const session = useSessionStore();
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
        <q-toolbar-title class="text-subtitle1 text-weight-medium">
          <router-link to="/restaurantes" class="text-white" style="text-decoration: none">
            {{ BRAND.name }} · Plataforma
          </router-link>
        </q-toolbar-title>
        <span class="gt-xs q-mr-md" data-test="operator-name">{{ session.operator?.name }}</span>
        <q-btn flat dense label="Sair" data-test="logout" @click="logout" />
      </q-toolbar>
      <q-banner v-if="error" class="bg-red-1 text-negative" role="alert">{{ error }}</q-banner>
    </q-header>
    <q-page-container>
      <router-view />
    </q-page-container>
  </q-layout>
</template>
