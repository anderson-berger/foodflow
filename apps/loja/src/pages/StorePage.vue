<script setup lang="ts">
import { ApiError, createApiClient } from '@foodflow/api-client';
import type { PublicStore } from '@foodflow/contracts';
import { onMounted, shallowRef } from 'vue';
import StoreNotFoundPage from './StoreNotFoundPage.vue';

type State =
  { status: 'loading' | 'not-found' | 'error' } | { status: 'ready'; store: PublicStore };

const api = createApiClient();
const state = shallowRef<State>({ status: 'loading' });

async function load() {
  state.value = { status: 'loading' };
  try {
    // hostname, e nunca host: o endereço da loja é gravado sem porta (spec 000, 10.7).
    const store = await api.getStoreByHost(location.hostname);
    state.value = { status: 'ready', store };
  } catch (error) {
    const notFound = error instanceof ApiError && error.status === 404;
    state.value = { status: notFound ? 'not-found' : 'error' };
  }
}

/** 10 ou 11 dígitos: (11) 3333-4444 ou (11) 98765-4321. */
const formatPhone = (phone: string) => phone.replace(/^(\d{2})(\d+)(\d{4})$/, '($1) $2-$3');

onMounted(load);
</script>

<template>
  <q-layout>
    <q-page-container>
      <StoreNotFoundPage v-if="state.status === 'not-found'" />

      <q-page v-else-if="state.status === 'loading'" class="flex flex-center">
        <q-spinner color="primary" size="3em" aria-label="Carregando" />
      </q-page>

      <q-page v-else-if="state.status === 'error'" class="column flex-center text-center q-pa-lg">
        <p role="alert">Não foi possível carregar a loja.</p>
        <q-btn color="primary" label="Tentar de novo" @click="load" />
      </q-page>

      <q-page v-else-if="state.status === 'ready'" class="store q-pa-md">
        <h1 class="text-h4 q-mt-md">{{ state.store.storeName }}</h1>
        <p v-if="state.store.units.length === 0">Nenhuma unidade disponível no momento.</p>
        <ul v-else class="store__units">
          <li v-for="unit in state.store.units" :key="unit.id" class="unit">
            <div class="unit__header">
              <h2 class="unit__name">{{ unit.name }}</h2>
              <span :class="['unit__status', unit.isOpen ? 'unit__status--open' : '']">
                {{ unit.isOpen ? 'Aberta agora' : 'Fechada' }}
              </span>
            </div>
            <p v-if="unit.addressLine" class="unit__detail">{{ unit.addressLine }}</p>
            <p v-if="unit.phone" class="unit__detail">
              <a :href="`tel:+55${unit.phone}`">{{ formatPhone(unit.phone) }}</a>
            </p>
          </li>
        </ul>
      </q-page>
    </q-page-container>
  </q-layout>
</template>

<style scoped>
.store {
  max-width: 640px;
  margin: 0 auto;
}

.store__units {
  padding: 0;
  list-style: none;
}

.unit {
  margin-bottom: 12px;
  padding: 16px;
  border: 1px solid var(--ff-color-border);
  border-radius: 8px;
  background: var(--ff-color-surface);
  /* Um nome sem espaços não pode alargar a página. */
  overflow-wrap: anywhere;
}

.unit__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.unit__name {
  margin: 0;
  font-size: 1.15rem;
  font-weight: 500;
  line-height: 1.4;
}

.unit__status {
  flex-shrink: 0;
  padding: 4px 10px;
  border-radius: 999px;
  background: var(--ff-color-closed-background);
  color: var(--ff-color-closed-text);
  font-size: 0.85rem;
  font-weight: 500;
}

.unit__status--open {
  background: var(--ff-color-open-background);
  color: var(--ff-color-open-text);
}

.unit__detail {
  margin: 6px 0 0;
  color: var(--ff-color-text-muted);
}

.unit__detail a {
  color: inherit;
}
</style>
