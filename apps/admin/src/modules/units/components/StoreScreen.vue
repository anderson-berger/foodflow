<script setup lang="ts">
// Moldura das telas de Loja: cabeçalho, seletor de unidade e o aviso de quando não há unidade.
// O slot `actions` leva ações extras da tela, ao lado do seletor.
import { onMounted } from 'vue';
import PageHeader from '../../../components/PageHeader.vue';
import PageShell from '../../../components/PageShell.vue';
import FfNotice from '../../../components/ui/FfNotice.vue';
import { useActiveUnitStore } from '../../../stores/active-unit';

defineProps<{ title: string; description: string }>();

const store = useActiveUnitStore();

onMounted(() => void store.load());
</script>

<template>
  <PageShell>
    <PageHeader class="store-screen__header" :title="title" :description="description">
      <template v-if="store.showSelector || $slots.actions" #actions>
        <slot name="actions" />
        <q-select
          v-if="store.showSelector"
          :model-value="store.activeId"
          :options="store.units"
          option-value="id"
          option-label="name"
          emit-value
          map-options
          @update:model-value="store.select"
          outlined
          stack-label
          label="Unidade"
          hide-bottom-space
          class="store-screen__unit"
        />
      </template>
    </PageHeader>

    <FfNotice v-if="store.error" tone="error">
      {{ store.error }}
      <template #action>
        <q-btn label="Recarregar" @click="store.load" flat no-caps dense />
      </template>
    </FfNotice>
    <q-linear-progress v-if="store.loading && !store.loaded" indeterminate />

    <FfNotice v-else-if="store.loaded && store.units.length === 0" tone="attention">
      Esta loja ainda não tem unidade. Fale com o suporte.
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
