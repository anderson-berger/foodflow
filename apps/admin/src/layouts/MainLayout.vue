<script setup lang="ts">
import { computed, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { errorMessage } from '../errors';
import { useSessionStore } from '../stores/session';
import { visibleMenu } from './menu';

const router = useRouter();
const route = useRoute();
const session = useSessionStore();

const drawer = ref(false);
const error = ref<string | null>(null);

const menu = computed(() => visibleMenu(session.can));

async function logout() {
  error.value = null;
  try {
    await session.logout();
    await router.push('/login');
  } catch (err) {
    error.value = `Não foi possível sair. ${errorMessage(err)}`;
  }
}

/** Duas rotas com o mesmo componente recriam a tela; a página com abas fica de pé. */
function viewKey(): string {
  const parent = route.matched[1];
  return parent?.children.length ? parent.path : route.path;
}
</script>

<template>
  <q-layout view="hHh lpR fFf">
    <!-- No celular, uma barra branca com o botão do menu; no desktop o menu é fixo. -->
    <q-header class="main-header lt-md">
      <q-toolbar>
        <q-btn flat round icon="menu" aria-label="Menu" @click="drawer = !drawer" />
        <q-toolbar-title>{{ session.me?.activeTenant?.name }}</q-toolbar-title>
      </q-toolbar>
    </q-header>

    <q-drawer v-model="drawer" show-if-above bordered :width="248" class="main-drawer">
      <div class="column no-wrap full-height">
        <div class="main-drawer__tenant">{{ session.me?.activeTenant?.name }}</div>
        <q-list class="col" padding>
          <template v-for="group in menu" :key="group.label">
            <q-expansion-item
              v-if="group.children"
              :label="group.label"
              :icon="group.icon"
              :default-opened="!!group.prefix && route.path.startsWith(group.prefix)"
              :content-inset-level="0.5"
            >
              <q-item
                v-for="child in group.children"
                :key="child.to"
                clickable
                :to="child.to"
                active-class="main-item--active"
              >
                <q-item-section>{{ child.label }}</q-item-section>
              </q-item>
            </q-expansion-item>
            <q-item v-else clickable :to="group.to" active-class="main-item--active">
              <q-item-section avatar><q-icon :name="group.icon" /></q-item-section>
              <q-item-section>{{ group.label }}</q-item-section>
            </q-item>
          </template>
        </q-list>
        <q-list padding>
          <q-item clickable @click="logout">
            <q-item-section avatar><q-icon name="logout" /></q-item-section>
            <q-item-section>Sair</q-item-section>
          </q-item>
        </q-list>
      </div>
    </q-drawer>

    <q-page-container>
      <q-banner v-if="error" class="bg-red-1 text-negative" role="alert">{{ error }}</q-banner>
      <router-view :key="viewKey()" />
    </q-page-container>
  </q-layout>
</template>

<style scoped>
.main-header {
  background: var(--ff-surface);
  color: var(--ff-text);
  border-bottom: 1px solid var(--ff-border);
}

.main-drawer__tenant {
  padding: 20px 16px 8px;
  font-size: 16px;
  font-weight: 700;
}

.main-item--active {
  background: var(--ff-primary-soft);
  color: var(--ff-primary);
  font-weight: 600;
}
</style>
