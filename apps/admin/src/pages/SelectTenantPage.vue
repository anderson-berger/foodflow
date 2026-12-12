<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { errorMessage } from '../errors';
import { useSessionStore } from '../stores/session';

const router = useRouter();
const session = useSessionStore();

const sending = ref(false);
const error = ref<string | null>(null);

async function choose(tenantId: string) {
  sending.value = true;
  error.value = null;
  try {
    await session.selectTenant(tenantId);
    await router.push('/inicio');
  } catch (err) {
    error.value = errorMessage(err);
    // A lista pode estar velha (acesso removido enquanto a tela estava aberta).
    await session.load().catch(() => undefined);
  } finally {
    sending.value = false;
  }
}

async function leave(query: Record<string, string> = {}) {
  error.value = null;
  try {
    await session.logout();
    await router.push({ path: '/login', query });
  } catch (err) {
    error.value = errorMessage(err);
  }
}

onMounted(async () => {
  const [first, ...others] = session.memberships;
  if (!first) await leave({ aviso: 'sem-empresa' });
  // Com uma só, não há o que escolher.
  else if (others.length === 0) await choose(first.tenantId);
});
</script>

<template>
  <q-layout>
    <q-page-container>
      <q-page class="flex flex-center q-pa-md">
        <q-card class="full-width" style="max-width: 360px">
          <q-card-section>
            <h1 class="text-h5 q-my-none">Escolha a empresa</h1>
          </q-card-section>
          <q-banner v-if="error" class="bg-red-1 text-negative" role="alert">{{ error }}</q-banner>
          <q-list separator>
            <q-item
              v-for="membership in session.memberships"
              :key="membership.tenantId"
              clickable
              :disable="sending"
              @click="choose(membership.tenantId)"
            >
              <q-item-section>{{ membership.tenantName }}</q-item-section>
              <q-item-section side><q-icon name="chevron_right" /></q-item-section>
            </q-item>
          </q-list>
          <q-card-actions>
            <q-btn flat text-color="dark" label="Sair" @click="leave()" />
          </q-card-actions>
        </q-card>
      </q-page>
    </q-page-container>
  </q-layout>
</template>
