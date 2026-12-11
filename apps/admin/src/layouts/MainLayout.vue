<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import StoreStatusCard from '../components/StoreStatusCard.vue';
import SupportBanner from '../components/SupportBanner.vue';
import { roleLabel } from '../modules/home/home-view';
import { errorMessage } from '../errors';
import { useActiveUnitStore } from '../stores/active-unit';
import { useSessionStore } from '../stores/session';
import { useThemeStore } from '../stores/theme';
import { showTenantSwitch, visibleMenu } from './menu';

const router = useRouter();
const route = useRoute();
const session = useSessionStore();
const theme = useThemeStore();
const units = useActiveUnitStore();

const drawer = ref(false);
/** Logo que não carrega cai na inicial do nome. */
const logoBroken = ref(false);
const error = ref<string | null>(null);

const menu = computed(() => visibleMenu(session.can));
const canSwitchTenant = computed(() => showTenantSwitch(session.memberships));
const tenantName = computed(() => session.me?.activeTenant?.name ?? '');
const initial = computed(() => tenantName.value.trim().charAt(0).toUpperCase() || 'F');

const profileName = computed(() => session.me?.account.name || session.me?.account.email || '');
const profileInitial = computed(() => profileName.value.trim().charAt(0).toUpperCase() || '?');
const profileRole = computed(() => (session.me?.role ? roleLabel(session.me.role) : ''));

onMounted(() => {
  void theme.load();
  // A lista de unidades alimenta o cartão do estado; o Início a recarrega ao abrir.
  if (!units.loaded) void units.load();
});
watch(
  () => theme.logoUrl,
  () => (logoBroken.value = false),
);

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
    <!-- A faixa de suporte vale em toda largura. No celular, a barra branca traz o botão do
         menu; no desktop o menu é fixo. -->
    <q-header class="main-header">
      <SupportBanner />
      <q-toolbar class="main-toolbar lt-md">
        <q-btn flat round icon="menu" aria-label="Menu" @click="drawer = !drawer" />
        <q-toolbar-title>{{ tenantName }}</q-toolbar-title>
      </q-toolbar>
    </q-header>

    <q-drawer v-model="drawer" show-if-above :width="264" class="main-drawer">
      <div class="column no-wrap full-height">
        <div class="main-drawer__tenant">
          <img
            v-if="theme.logoUrl && !logoBroken"
            :src="theme.logoUrl"
            alt=""
            class="main-drawer__logo"
            @error="logoBroken = true"
          />
          <span v-else class="main-drawer__logo main-drawer__logo--initial" aria-hidden="true">
            {{ initial }}
          </span>
          <span class="main-drawer__name">{{ tenantName }}</span>
        </div>
        <q-list class="col main-list main-nav" padding>
          <template v-for="group in menu" :key="group.label">
            <q-expansion-item
              v-if="group.children"
              :label="group.label"
              :icon="group.icon"
              :default-opened="!!group.prefix && route.path.startsWith(group.prefix)"
              :content-inset-level="1"
              class="main-group"
            >
              <q-item
                v-for="child in group.children"
                :key="child.to"
                class="main-item"
                clickable
                :to="child.to"
                active-class="main-item--active"
              >
                <q-item-section>{{ child.label }}</q-item-section>
              </q-item>
            </q-expansion-item>
            <q-item
              v-else
              clickable
              class="main-item"
              :to="group.to"
              active-class="main-item--active"
            >
              <q-item-section avatar><q-icon :name="group.icon" /></q-item-section>
              <q-item-section>{{ group.label }}</q-item-section>
            </q-item>
          </template>
        </q-list>
        <StoreStatusCard />
        <div class="main-profile">
          <span class="main-profile__avatar" aria-hidden="true">{{ profileInitial }}</span>
          <div class="main-profile__text">
            <div class="main-profile__name">{{ profileName }}</div>
            <div v-if="profileRole" class="main-profile__role">{{ profileRole }}</div>
          </div>
        </div>
        <q-list class="main-list" padding>
          <q-item v-if="canSwitchTenant" clickable class="main-item" to="/empresa">
            <q-item-section avatar><q-icon name="swap_horiz" /></q-item-section>
            <q-item-section>Trocar de empresa</q-item-section>
          </q-item>
          <q-item clickable class="main-item" @click="logout">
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
  background: transparent;
  color: var(--ff-text);
}

.main-toolbar {
  background: var(--ff-surface);
  box-shadow: var(--ff-shadow-card);
}

.main-drawer__tenant {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 24px 20px 12px;
}

.main-drawer__logo {
  flex: none;
  width: 44px;
  height: 44px;
  object-fit: cover;
  border-radius: 14px;
}

.main-drawer__logo--initial {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-family: var(--ff-font-display);
  font-size: 20px;
  font-weight: 700;
  color: var(--ff-primary);
  background: var(--ff-primary-soft);
}

.main-drawer__name {
  min-width: 0;
  font-family: var(--ff-font-display);
  font-size: 17px;
  font-weight: 700;
  line-height: 1.25;
  overflow-wrap: anywhere;
}

.main-list {
  padding-inline: 12px;
}

/* Em tela baixa, só o menu rola; o cartão da loja, o perfil e o Sair ficam embaixo. */
.main-nav {
  min-height: 0;
  overflow-y: auto;
}

.main-item,
.main-group :deep(.q-item) {
  min-height: 48px;
  margin-bottom: 2px;
  font-size: 15px;
  color: var(--ff-text-secondary);
  border-radius: var(--ff-radius-field);
}

.main-item--active {
  background: var(--ff-primary-soft);
  color: var(--ff-primary);
  font-weight: 600;
}

.main-profile {
  display: flex;
  gap: 12px;
  align-items: center;
  padding: 8px 24px;
}

.main-profile__avatar {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  font-weight: 700;
  color: var(--ff-primary);
  background: var(--ff-primary-soft);
  border-radius: 50%;
}

.main-profile__text {
  min-width: 0;
}

.main-profile__name {
  overflow: hidden;
  font-size: 14px;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.main-profile__role {
  font-size: 12px;
  color: var(--ff-text-3);
}
</style>
