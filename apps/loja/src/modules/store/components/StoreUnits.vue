<script setup lang="ts">
// "Nossas unidades" no fim da loja (spec 003, 7.1).
import { computed } from 'vue';
import UiStatus from '../../../ui/UiStatus.vue';

const props = defineProps<{
  units: {
    id: string;
    name: string;
    isOpen: boolean;
    addressLine: string | null;
    phone: string | null;
  }[];
}>();

// Spec 014: com uma unidade só, ela leva o nome do restaurante, que já está no topo da loja.
const single = computed(() => props.units.length === 1);

/** 10 ou 11 dígitos: (11) 3333-4444 ou (11) 98765-4321. */
const formatPhone = (phone: string) => phone.replace(/^(\d{2})(\d+)(\d{4})$/, '($1) $2-$3');
</script>

<template>
  <section class="units">
    <h2 class="units__title">{{ single ? 'Nossa loja' : 'Nossas unidades' }}</h2>
    <p v-if="units.length === 0" class="units__empty">Nenhuma unidade disponível no momento.</p>
    <ul v-else class="units__list">
      <li v-for="unit in units" :key="unit.id" class="unit">
        <div class="unit__header">
          <h2 v-if="!single" class="unit__name">{{ unit.name }}</h2>
          <UiStatus :open="unit.isOpen">{{ unit.isOpen ? 'Aberta agora' : 'Fechada' }}</UiStatus>
        </div>
        <p v-if="unit.addressLine" class="unit__detail">{{ unit.addressLine }}</p>
        <p v-if="unit.phone" class="unit__detail">
          <a :href="`tel:+55${unit.phone}`">{{ formatPhone(unit.phone) }}</a>
        </p>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.units__title {
  margin: var(--ff-space-6) 0 var(--ff-space-3);
  color: var(--ff-ink);
  font-family: var(--ff-font-display);
  font-size: 24px;
  font-weight: 700;
  line-height: 28px;
}
.units__empty {
  color: var(--ff-ink-2);
}
.units__list {
  display: flex;
  flex-direction: column;
  gap: var(--ff-space-3);
  margin: 0;
  padding: 0;
  list-style: none;
}
.unit {
  padding: var(--ff-space-4);
  border: 1px solid var(--ff-line);
  border-radius: var(--ff-radius-lg);
  background: var(--ff-surface);
  /* Um nome sem espaços não pode alargar a página. */
  overflow-wrap: anywhere;
}
.unit__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--ff-space-3);
}
.unit__name {
  margin: 0;
  color: var(--ff-ink);
  font-size: 18px;
  font-weight: 700;
  line-height: 24px;
}
.unit__header > :deep(.ui-status) {
  flex: none;
}
.unit__detail {
  margin: var(--ff-space-2) 0 0;
  color: var(--ff-ink-2);
}
.unit__detail a {
  color: inherit;
}
</style>
