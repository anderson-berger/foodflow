<script setup lang="ts">
import { ref } from 'vue';
import { useSessionStore } from '../../../stores/session';
import StoreScreen from '../components/StoreScreen.vue';
import UnitDataForm from '../components/UnitDataForm.vue';

const session = useSessionStore();
const saved = ref(false);
</script>

<template>
  <StoreScreen title="Dados da loja" description="Nome, telefone e endereço da unidade.">
    <template #default="{ unitId }">
      <q-banner v-if="saved" class="bg-green-1 q-mb-md" role="status">Dados salvos.</q-banner>
      <UnitDataForm :id="unitId" :readonly="!session.can('units.update')" @saved="saved = true" />
    </template>
  </StoreScreen>
</template>
