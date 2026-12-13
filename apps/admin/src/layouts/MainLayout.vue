<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import StoreStatusPill from '../components/StoreStatusPill.vue';
import SupportBanner from '../components/SupportBanner.vue';
import { hasNoShifts } from '../modules/units/unit-status';
import { roleLabel } from '../modules/home/home-view';
import { errorMessage } from '../errors';
import { useActiveUnitStore } from '../stores/active-unit';
import { useSessionStore } from '../stores/session';
import { useThemeStore } from '../stores/theme';
import { breadcrumb, showTenantSwitch, visibleMenu } from './menu';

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
/** Sem turno nenhum, a loja nunca abre: o item Horários ganha um ponto. */
const noShifts = computed(() => (units.active ? hasNoShifts(units.active.status) : false));
const where = computed(() => breadcrumb(route.path));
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
  <q-layout view="lHh LpR fFf">
    <q-header class="main-header" bordered>
      <SupportBanner />
      <q-toolbar class="main-toolbar">
        <q-btn
          class="lt-md"
          flat
          text-color="dark"
          round
          icon="sym_r_menu"
          aria-label="Abrir o menu"
          @click="drawer = !drawer"
        />
        <span class="main-toolbar__tenant lt-md">{{ tenantName }}</span>
        <nav v-if="where" class="main-where gt-sm" aria-label="Onde estou">
          <template v-if="where.section">
            <span>{{ where.section }}</span>
            <span class="main-where__bar" aria-hidden="true">/</span>
          </template>
          <span class="main-where__label">{{ where.label }}</span>
        </nav>
        <q-space />
        <StoreStatusPill />
        <q-btn flat no-caps text-color="dark" class="main-profile" aria-label="Abrir o perfil">
          <span class="main-profile__avatar" aria-hidden="true">{{ profileInitial }}</span>
          <span class="main-profile__text gt-sm">
            <span class="main-profile__name">{{ profileName }}</span>
            <span v-if="profileRole" class="main-profile__role">{{ profileRole }}</span>
          </span>
          <q-icon class="gt-sm" name="sym_r_expand_more" size="20px" />
          <q-menu anchor="bottom right" self="top right" :offset="[0, 8]">
            <q-list class="main-profile__menu">
              <div class="main-profile__email">{{ session.me?.account.email }}</div>
              <q-item
                v-if="canSwitchTenant"
                v-close-popup
                clickable
                class="main-profile__item"
                to="/empresa"
              >
                <q-item-section avatar
                  ><q-icon name="sym_r_swap_horiz" size="20px"
                /></q-item-section>
                <q-item-section>Trocar de empresa</q-item-section>
              </q-item>
              <q-item
                v-close-popup
                clickable
                class="main-profile__item text-negative"
                @click="logout"
              >
                <q-item-section avatar><q-icon name="sym_r_logout" size="20px" /></q-item-section>
                <q-item-section>Sair</q-item-section>
              </q-item>
            </q-list>
          </q-menu>
        </q-btn>
      </q-toolbar>
    </q-header>

    <q-drawer v-model="drawer" show-if-above :width="248" bordered class="main-drawer">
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
        <nav class="col main-nav" aria-label="Menu">
          <section v-for="section in menu" :key="section.label" class="main-section">
            <div class="main-section__label">{{ section.label }}</div>
            <q-list>
              <q-item
                v-for="item in section.items"
                :key="item.to"
                clickable
                class="main-item"
                :to="item.to"
                active-class="main-item--active"
              >
                <q-item-section avatar><q-icon :name="item.icon" size="20px" /></q-item-section>
                <q-item-section>{{ item.label }}</q-item-section>
                <q-item-section v-if="item.attention === 'no-shifts' && noShifts" side>
                  <span class="main-item__dot" role="img" aria-label="Sem horário cadastrado" />
                </q-item-section>
              </q-item>
            </q-list>
          </section>
        </nav>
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
  color: var(--ff-text);
  background: var(--ff-surface);
  box-shadow: none;
}

.main-toolbar {
  min-height: 56px;
  gap: 12px;
  padding-inline: var(--ff-col-pad);
}

.main-toolbar__tenant {
  min-width: 0;
  overflow: hidden;
  font-family: var(--ff-font-display);
  font-size: 16px;
  font-weight: 700;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.main-where {
  display: flex;
  gap: 8px;
  font-size: 14px;
}

.main-where__bar {
  color: var(--ff-text-3);
}

.main-where__label {
  font-weight: 600;
  color: var(--ff-text);
}

.main-drawer__tenant {
  display: flex;
  flex: none;
  gap: 12px;
  align-items: center;
  height: 64px;
  padding: 0 20px;
  border-bottom: 1px solid var(--ff-border);
}

.main-drawer__logo {
  flex: none;
  width: 32px;
  height: 32px;
  object-fit: cover;
  border-radius: 10px;
}

.main-drawer__logo--initial {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-family: var(--ff-font-display);
  font-size: 16px;
  font-weight: 700;
  color: #fff;
  background: var(--ff-primary);
}

.main-drawer__name {
  min-width: 0;
  overflow: hidden;
  font-family: var(--ff-font-display);
  font-size: 16px;
  font-weight: 700;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* Em tela baixa, só a lista rola. */
.main-nav {
  min-height: 0;
  padding: 8px 12px 16px;
  overflow-y: auto;
}

.main-section__label {
  padding: 16px 12px 6px;
  font-size: 11.5px;
  font-weight: 600;
  color: var(--ff-text-3);
  text-transform: uppercase;
  letter-spacing: 0.06em;
}

.main-item {
  min-height: 44px;
  margin-bottom: 2px;
  font-size: 14px;
  font-weight: 500;
  color: var(--ff-text-secondary);
  border-radius: 10px;
}

.main-item :deep(.q-item__section--avatar) {
  min-width: 0;
  padding-right: 12px;
}

.main-item__dot {
  display: block;
  width: 8px;
  height: 8px;
  background: var(--ff-warning-dot);
  border-radius: 50%;
}

.main-item:hover {
  background: var(--ff-neutral-soft);
}

.main-item--active,
.main-item--active:hover {
  font-weight: 600;
  color: var(--ff-primary);
  background: var(--ff-primary-soft);
}

@media (min-width: 1024px) {
  .main-toolbar {
    min-height: 64px;
  }

  .main-item {
    min-height: 40px;
  }
}

.main-profile {
  flex: none;
  min-height: 0;
  padding: 4px 8px;
}

.main-profile :deep(.q-btn__content) {
  flex-wrap: nowrap;
  gap: 10px;
}

.main-profile__avatar {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  font-weight: 700;
  color: var(--ff-primary);
  background: var(--ff-primary-soft);
  border-radius: 50%;
}

.main-profile__text {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  line-height: 1.25;
}

.main-profile__name {
  max-width: 160px;
  overflow: hidden;
  font-size: 13.5px;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.main-profile__role {
  font-size: 12px;
  color: var(--ff-text-3);
}

.main-profile__menu {
  width: 220px;
  padding: 4px 0;
}

.main-profile__item {
  min-height: 40px;
  margin: 0 4px;
  border-radius: 10px;
}

.main-profile__item :deep(.q-item__section--avatar) {
  min-width: 0;
  padding-right: 12px;
}

.main-profile__email {
  padding: 8px 16px;
  overflow: hidden;
  font-size: 12.5px;
  color: var(--ff-text-3);
  text-overflow: ellipsis;
}
</style>
