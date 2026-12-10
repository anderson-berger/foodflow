<script setup lang="ts">
import { computed, ref } from 'vue';
import { useRouter } from 'vue-router';
import { api } from '../boot/api';
import { errorMessage } from '../errors';
import { useSessionStore } from '../stores/session';

const router = useRouter();
const session = useSessionStore();

const visible = computed(() => session.me?.role === 'support');
const tenantName = computed(() => session.me?.activeTenant?.name ?? '');
const leaving = ref(false);
const error = ref<string | null>(null);

/** Desliga o vínculo, encerra a sessão e volta ao login com o aviso (spec 010, S3). */
async function leave() {
  error.value = null;
  leaving.value = true;
  try {
    await api.staffLeaveSupport();
    await session.logout();
    await router.push({ path: '/login', query: { aviso: 'suporte-encerrado' } });
  } catch (err) {
    error.value = `Não foi possível sair do suporte. ${errorMessage(err)}`;
  } finally {
    leaving.value = false;
  }
}
</script>

<template>
  <div v-if="visible" class="support-banner" data-test="support-banner">
    <q-icon name="support_agent" size="20px" class="support-banner__icon" aria-hidden="true" />
    <span class="support-banner__text">
      <strong>Modo suporte</strong>
      <span class="support-banner__tenant gt-xs"> · {{ tenantName }}</span>
    </span>
    <span v-if="error" class="support-banner__error" role="alert">{{ error }}</span>
    <q-btn
      flat
      dense
      no-caps
      class="support-banner__leave"
      :loading="leaving"
      data-test="support-leave"
      @click="leave"
    >
      <span class="gt-xs">Sair do suporte</span>
      <span class="lt-sm">Sair</span>
    </q-btn>
  </div>
</template>

<style scoped>
.support-banner {
  display: flex;
  gap: 8px;
  align-items: center;
  min-height: 44px;
  padding: 4px 16px;
  font-size: 14px;
  color: var(--ff-warning);
  background: var(--ff-warning-bg);
  border-bottom: 2px solid var(--ff-warning-dot);
}

.support-banner__icon {
  flex: none;
}

.support-banner__text {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.support-banner__error {
  font-size: 12px;
}

.support-banner__leave {
  flex: none;
  font-weight: 600;
  color: var(--ff-warning);
}
</style>
