<script setup lang="ts">
// O campo de cupom do resumo do checkout (spec 008, seção 9): digitar e aplicar, ou o chip
// com o código aplicado e "Remover". A recusa aparece abaixo.
import UiAlert from '../../../ui/UiAlert.vue';
import UiButton from '../../../ui/UiButton.vue';
import UiField from '../../../ui/UiField.vue';

const input = defineModel<string>({ required: true });
defineProps<{
  /** O código aplicado; nulo sem cupom. */
  code: string | null;
  error: string | null;
  checking: boolean;
}>();
defineEmits<{ apply: []; remove: [] }>();
</script>

<template>
  <div class="coupon">
    <template v-if="code">
      <div class="coupon__applied">
        <span class="coupon__chip">{{ code }}</span>
        <UiButton
          variant="tertiary"
          :aria-label="`Remover o cupom ${code}`"
          @click="$emit('remove')"
        >
          Remover
        </UiButton>
      </div>
      <UiAlert v-if="error" kind="error">{{ error }}</UiAlert>
    </template>
    <div v-else class="coupon__form">
      <UiField
        v-model="input"
        class="coupon__field"
        name="coupon"
        label="Cupom"
        autocomplete="off"
        :maxlength="30"
        :error="error ?? ''"
        @keydown.enter.prevent="input.trim() && !checking && $emit('apply')"
      />
      <UiButton :disabled="!input.trim() || checking" :loading="checking" @click="$emit('apply')">
        Aplicar
      </UiButton>
    </div>
  </div>
</template>

<style scoped>
.coupon {
  display: grid;
  gap: var(--ff-space-2);
  padding: var(--ff-space-3) 0;
  border-top: 1px solid var(--ff-line);
}

.coupon__form {
  display: flex;
  align-items: flex-start;
  gap: var(--ff-space-2);
}

.coupon__field {
  flex: 1;
  min-width: 0;
}

/* O botão alinha com o campo, abaixo do rótulo. */
.coupon__form > :last-child {
  margin-top: 22px;
}

/* O código aplicado: parece o chip ativo, mas não é botão (não há o que clicar). */
.coupon__chip {
  display: inline-flex;
  align-items: center;
  height: 44px;
  padding: 0 var(--ff-space-4);
  border-radius: var(--ff-radius-pill);
  background: var(--ff-ink);
  color: var(--ff-surface);
  font-size: 14px;
  font-weight: 700;
}

.coupon__applied {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--ff-space-2);
}
</style>
