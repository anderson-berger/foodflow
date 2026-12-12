<script setup lang="ts">
// O diálogo "Sair sem salvar?" do useLeaveGuard.

defineEmits<{ answer: [leave: boolean] }>();
const open = defineModel<boolean>({ required: true });
</script>

<template>
  <q-dialog v-model="open" persistent>
    <q-card class="leave-card">
      <q-card-section>
        <h2 class="leave-card__title">Sair sem salvar?</h2>
        <p class="leave-card__text">As alterações desta tela serão perdidas.</p>
      </q-card-section>
      <q-card-actions align="right" class="leave-card__actions">
        <q-btn
          class="ff-btn"
          label="Continuar editando"
          @click="$emit('answer', false)"
          outline
          no-caps
        />
        <q-btn
          class="ff-btn"
          label="Sair sem salvar"
          @click="$emit('answer', true)"
          flat
          no-caps
          color="negative"
        />
      </q-card-actions>
    </q-card>
  </q-dialog>
</template>

<style scoped>
.leave-card {
  width: min(440px, 92vw);
  border-radius: var(--ff-radius-card);
}

.leave-card__title {
  margin: 0;
  font-size: 20px;
  font-weight: 700;
}

.leave-card__text {
  margin: 8px 0 0;
  color: var(--ff-text-secondary);
}

.leave-card__actions {
  gap: 8px;
  padding: 8px 16px 20px;
}
</style>
