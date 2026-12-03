<script setup lang="ts">
// A barra de condições abaixo do cabeçalho (spec 005, seção 11). Sem título: os testes contam os h2.
defineProps<{ parts: string[] }>();
const emit = defineEmits<{ details: [] }>();
</script>

<template>
  <div class="conditions">
    <ul class="conditions__parts">
      <li v-for="part in parts" :key="part">{{ part }}</li>
    </ul>
    <q-btn
      flat
      dense
      no-caps
      color="primary"
      label="Horários e pagamento"
      @click="emit('details')"
    />
  </div>
</template>

<style scoped>
.conditions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 12px;
  padding: 8px 16px;
  border-bottom: 1px solid var(--ff-color-border);
  font-size: 0.9rem;
}

.conditions__parts {
  display: flex;
  flex-wrap: wrap;
  margin: 0;
  padding: 0;
  list-style: none;
}

.conditions__parts li + li::before {
  content: '·';
  margin: 0 8px;
}
</style>
