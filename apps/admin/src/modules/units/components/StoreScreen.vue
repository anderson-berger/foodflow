<script setup lang="ts">
// Moldura das telas de Loja: cabeçalho, seletor de unidade e o aviso de quando não há unidade.
import { onMounted } from 'vue';
import PageHeader from '../../../components/PageHeader.vue';
import PageShell from '../../../components/PageShell.vue';
import FfButton from '../../../components/ui/FfButton.vue';
import FfField from '../../../components/ui/FfField.vue';
import FfNotice from '../../../components/ui/FfNotice.vue';
import { useActiveUnitStore } from '../../../stores/active-unit';
import { useSessionStore } from '../../../stores/session';

defineProps<{ title: string; description: string }>();

const session = useSessionStore();
const store = useActiveUnitStore();

onMounted(() => void store.load());
</script>

<template>
  <PageShell narrow>
    <PageHeader
      class="store-screen__header"
      eyebrow="Loja"
      :title="title"
      :description="description"
    >
      <template v-if="store.showSelector" #actions>
        <FfField label="Unidade" class="store-screen__unit">
          <template #default="{ id }">
            <q-select
              :model-value="store.activeId"
              :for="id"
              :options="store.units"
              option-value="id"
              option-label="name"
              emit-value
              map-options
              outlined
              @update:model-value="store.select"
            />
          </template>
        </FfField>
      </template>
    </PageHeader>

    <FfNotice v-if="store.error" tone="error">
      {{ store.error }}
      <template #action>
        <FfButton variant="text" compact label="Recarregar" @click="store.load" />
      </template>
    </FfNotice>
    <q-linear-progress v-if="store.loading && !store.loaded" indeterminate />

    <FfNotice v-else-if="store.loaded && store.units.length === 0" tone="attention">
      Você ainda não tem uma unidade. Crie a unidade para configurar a loja.
      <template v-if="session.can('units.create')" #action>
        <FfButton variant="text" compact label="Criar unidade" to="/loja/unidades/nova" />
      </template>
    </FfNotice>

    <slot v-else-if="store.activeId" :key="store.activeId" :unit-id="store.activeId" />
  </PageShell>
</template>

<style scoped>
.store-screen__unit {
  min-width: 240px;
}

@media (max-width: 599px) {
  .store-screen__header :deep(.page-header__actions) {
    width: 100%;
  }

  .store-screen__unit {
    width: 100%;
  }
}
</style>
