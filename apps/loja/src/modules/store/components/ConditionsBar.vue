<script setup lang="ts">
// As condições da loja e o botão dos horários, abaixo do topo (spec 003, 7.1).
import UiButton from '../../../ui/UiButton.vue';

defineProps<{ parts: string[] }>();
const emit = defineEmits<{ details: [] }>();
</script>

<template>
  <section class="conditions" aria-label="Condições da loja">
    <ul class="conditions__parts">
      <li v-for="part in parts" :key="part">{{ part }}</li>
    </ul>
    <UiButton class="conditions__button" variant="tertiary" @click="emit('details')">
      Horários e pagamento
    </UiButton>
  </section>
</template>

<style scoped>
.conditions {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--ff-space-2);
  margin-top: var(--ff-space-4);
}
/* O "·" fica na margem esquerda de cada item. Recuada 20 px e recortada, a lista esconde
   o "·" de quem abre uma linha. */
.conditions__parts {
  display: flex;
  flex-wrap: wrap;
  margin: 0 0 0 -20px;
  padding: 0;
  clip-path: inset(0 0 0 20px);
  color: var(--ff-ink-2);
  font-size: 14px;
  line-height: 20px;
  list-style: none;
}
.conditions__parts li {
  margin-left: 20px;
}
.conditions__parts li::before {
  content: '·';
  display: inline-block;
  width: 20px;
  margin-left: -20px;
  text-align: center;
}
/* O botão tem 16 px de respiro dentro: puxa para o texto alinhar à margem. */
.conditions__button {
  margin-left: calc(-1 * var(--ff-space-4));
}
@media (min-width: 1024px) {
  .conditions {
    flex-direction: row;
    align-items: center;
    justify-content: space-between;
    gap: var(--ff-space-4);
  }
  .conditions__button {
    margin: 0 calc(-1 * var(--ff-space-4)) 0 0;
  }
}
</style>
