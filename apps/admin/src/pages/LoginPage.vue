<script setup lang="ts">
import { computed, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { BRAND } from '@foodflow/contracts';
import {
  loginErrorMessage,
  NO_COMPANY_MESSAGE,
  PASSWORD_SET_MESSAGE,
  SESSION_EXPIRED_MESSAGE,
  SUPPORT_LEFT_MESSAGE,
} from '../errors';
import { useSessionStore } from '../stores/session';

const route = useRoute();
const router = useRouter();
const session = useSessionStore();

const email = ref('');
const password = ref('');
const sending = ref(false);
const failure = ref<string | null>(null);
const WARNINGS: Record<string, string> = {
  'sem-empresa': NO_COMPANY_MESSAGE,
  'sessao-expirada': SESSION_EXPIRED_MESSAGE,
  'senha-definida': PASSWORD_SET_MESSAGE,
  'suporte-encerrado': SUPPORT_LEFT_MESSAGE,
};
const NOTICES = ['senha-definida', 'suporte-encerrado'];
const isNotice = computed(() => !failure.value && NOTICES.includes(String(route.query.aviso)));
const message = computed(() => failure.value ?? WARNINGS[String(route.query.aviso)] ?? null);

async function submit() {
  sending.value = true;
  failure.value = null;
  try {
    await session.login({ email: email.value, password: password.value });
    if (session.memberships.length === 0) {
      await session.logout();
      failure.value = NO_COMPANY_MESSAGE;
      return;
    }
    // Com uma empresa só, a API já a deixa ativa.
    await router.push(session.me?.activeTenant ? '/inicio' : '/empresa');
  } catch (error) {
    failure.value = loginErrorMessage(error);
  } finally {
    sending.value = false;
  }
}
</script>

<template>
  <q-layout>
    <q-page-container>
      <q-page class="flex flex-center q-pa-md">
        <q-card class="full-width" style="max-width: 360px">
          <q-card-section>
            <h1 class="text-h5 q-my-none">{{ BRAND.name }}</h1>
          </q-card-section>
          <q-card-section>
            <q-banner
              v-if="message"
              class="q-mb-md"
              :class="isNotice ? 'bg-green-1 text-positive' : 'bg-red-1 text-negative'"
              :role="isNotice ? 'status' : 'alert'"
            >
              {{ message }}
            </q-banner>
            <q-form class="column q-gutter-y-md" @submit="submit">
              <q-input v-model="email" label="E-mail" type="email" autocomplete="username" />
              <q-input
                v-model="password"
                label="Senha"
                type="password"
                autocomplete="current-password"
              />
              <q-btn
                type="submit"
                color="primary"
                label="Entrar"
                :loading="sending"
                :disable="!email || !password"
              />
            </q-form>
          </q-card-section>
        </q-card>
      </q-page>
    </q-page-container>
  </q-layout>
</template>
