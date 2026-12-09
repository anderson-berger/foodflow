<script setup lang="ts">
import { ref } from 'vue';
import { useSessionStore } from '../../../stores/session';
import FfNotice from '../../../components/ui/FfNotice.vue';
import StoreScreen from '../components/StoreScreen.vue';
import UnitDataForm from '../components/UnitDataForm.vue';

const session = useSessionStore();
const saved = ref(false);
</script>

<template>
  <StoreScreen title="Dados da loja" description="Nome, telefone e endereço da unidade.">
    <template #default="{ unitId }">
      <FfNotice v-if="saved">Dados salvos.</FfNotice>
      <UnitDataForm :id="unitId" :readonly="!session.can('units.update')" @saved="saved = true" />
    </template>
  </StoreScreen>
</template>
