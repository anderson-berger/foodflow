<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ApiError } from '@foodflow/api-client';
import type { InviteInfo } from '@foodflow/contracts';
import { BRAND } from '@foodflow/contracts';
import { api } from '../boot/api';
import { INVITE_INVALID_MESSAGE, loginErrorMessage } from '../errors';

const MIN_LENGTH = 10;
const PASSWORD_RANGE_MESSAGE = 'A senha precisa ter de 10 a 200 caracteres.';
const MISMATCH_MESSAGE = 'As senhas não são iguais.';

const route = useRoute();
const router = useRouter();

// O token fica só na memória: a URL é trocada logo, para ele sair do histórico e do Referer.
const rawToken = route.query.token;
const token = typeof rawToken === 'string' ? rawToken : '';

const state = ref<'loading' | 'ready' | 'invalid'>('loading');
const invite = ref<InviteInfo | null>(null);
const password = ref('');
const repeat = ref('');
const sending = ref(false);
const failure = ref<string | null>(null);
const mismatch = ref(false);

const short = computed(() => password.value.length > 0 && password.value.length < MIN_LENGTH);

const isInvalidLink = (error: unknown) =>
  error instanceof ApiError &&
  (error.code === 'invite_invalid' || error.code === 'validation_failed');

onMounted(async () => {
  await router.replace({ path: '/definir-senha' });
  if (!token) {
    state.value = 'invalid';
    return;
  }
  try {
    invite.value = await api.checkInvite({ token });
    state.value = 'ready';
  } catch (error) {
    if (isInvalidLink(error)) state.value = 'invalid';
    else {
      state.value = 'ready';
      failure.value = loginErrorMessage(error);
    }
  }
});

async function submit() {
  failure.value = null;
  mismatch.value = password.value !== repeat.value;
  if (mismatch.value) return;
  sending.value = true;
  try {
    await api.acceptInvite({ token, password: password.value });
    await router.push({ path: '/login', query: { aviso: 'senha-definida' } });
  } catch (error) {
    if (error instanceof ApiError && error.code === 'invite_invalid') state.value = 'invalid';
    else if (error instanceof ApiError && error.code === 'validation_failed') {
      failure.value = PASSWORD_RANGE_MESSAGE;
    } else failure.value = loginErrorMessage(error);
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

          <q-card-section v-if="state === 'loading'" class="text-center" aria-busy="true">
            <q-spinner color="primary" size="32px" />
          </q-card-section>

          <q-card-section v-else-if="state === 'invalid'">
            <q-banner class="bg-red-1 text-negative" role="alert">
              {{ INVITE_INVALID_MESSAGE }}
            </q-banner>
          </q-card-section>

          <q-card-section v-else-if="invite">
            <p class="text-body1">Olá, {{ invite.name }}. Defina a sua senha.</p>
            <q-banner v-if="failure" class="bg-red-1 text-negative q-mb-md" role="alert">
              {{ failure }}
            </q-banner>
            <q-form class="column q-gutter-y-md" @submit="submit">
              <q-input
                v-model="password"
                label="Senha nova"
                type="password"
                autocomplete="new-password"
                maxlength="200"
                :hint="`Mínimo de ${MIN_LENGTH} caracteres`"
                :error="short"
                :error-message="`Use pelo menos ${MIN_LENGTH} caracteres.`"
                @update:model-value="mismatch = false"
              />
              <q-input
                v-model="repeat"
                label="Repita a senha"
                type="password"
                autocomplete="new-password"
                maxlength="200"
                :error="mismatch"
                :error-message="MISMATCH_MESSAGE"
                @update:model-value="mismatch = false"
              />
              <q-btn
                type="submit"
                color="primary"
                label="Definir senha"
                :loading="sending"
                :disable="password.length < MIN_LENGTH || !repeat"
              />
            </q-form>
          </q-card-section>
        </q-card>
      </q-page>
    </q-page-container>
  </q-layout>
</template>
