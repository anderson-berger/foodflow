<script setup lang="ts">
import { BRAND } from '@foodflow/contracts';
import { computed, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { loginErrorMessage, SESSION_EXPIRED_MESSAGE } from '../errors';
import { useSessionStore } from '../stores/session';

const route = useRoute();
const router = useRouter();
const session = useSessionStore();

const email = ref('');
const password = ref('');
const sending = ref(false);
const failure = ref<string | null>(null);
const message = computed(
  () => failure.value ?? (route.query.aviso === 'sessao-expirada' ? SESSION_EXPIRED_MESSAGE : null),
);

async function submit() {
  sending.value = true;
  failure.value = null;
  try {
    await session.login({ email: email.value, password: password.value });
    await router.push('/restaurantes');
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
            <div class="text-subtitle2 text-grey-8">Plataforma</div>
          </q-card-section>
          <q-card-section>
            <q-banner v-if="message" class="q-mb-md bg-red-1 text-negative" role="alert">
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
