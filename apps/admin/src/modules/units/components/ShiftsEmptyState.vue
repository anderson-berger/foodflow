<script setup lang="ts">
// Loja sem nenhum turno: o dono escolhe um ponto de partida. Nada é gravado aqui.
import { ref } from 'vue';
import FfCard from '../../../components/ui/FfCard.vue';
import FfTag from '../../../components/ui/FfTag.vue';
import { TEMPLATES, type EmptyChoice } from '../shifts-form';

const emit = defineEmits<{ continue: [choice: EmptyChoice] }>();

const options: {
  id: EmptyChoice;
  label: string;
  description: string;
  hint?: string | undefined;
}[] = [
  ...TEMPLATES.map((template) => ({
    id: template.id,
    label: template.label,
    description: template.description,
    hint: template.id === 'dinner' ? 'Comum em pizzarias' : undefined,
  })),
  { id: 'blank', label: 'Do zero', description: 'Você escolhe os dias e as horas' },
];

const selected = ref<EmptyChoice>('dinner');
</script>

<template>
  <FfCard title="Sua loja ainda não tem horário">
    <p class="empty__text">
      Enquanto não houver nenhum turno, a vitrine fica fechada e ninguém consegue pedir. Comece por
      um modelo e ajuste os detalhes depois — nada vai ao ar até você salvar.
    </p>
    <div class="empty__options" role="radiogroup" aria-label="Modelo de horário">
      <button
        v-for="option in options"
        :key="option.id"
        type="button"
        role="radio"
        class="empty__option"
        :class="{ 'empty__option--selected': selected === option.id }"
        :aria-checked="selected === option.id"
        @click="selected = option.id"
      >
        <span class="empty__label">{{ option.label }}</span>
        <span class="empty__description">{{ option.description }}</span>
        <FfTag v-if="option.hint" tone="primary" :label="option.hint" />
      </button>
    </div>
    <div>
      <q-btn
        label="Continuar com este modelo"
        color="primary"
        unelevated
        no-caps
        @click="emit('continue', selected)"
      />
    </div>
  </FfCard>
</template>

<style scoped>
.empty__text {
  margin: 0;
  color: var(--ff-text-3);
}

.empty__options {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 12px;
}

.empty__option {
  display: flex;
  flex-direction: column;
  gap: 6px;
  align-items: flex-start;
  padding: 16px;
  font: inherit;
  color: var(--ff-text);
  text-align: left;
  cursor: pointer;
  background: var(--ff-surface);
  border: 1px solid var(--ff-border);
  border-radius: var(--ff-radius-card);
}

.empty__option--selected {
  background: var(--ff-primary-soft);
  border-color: var(--ff-primary);
}

.empty__label {
  font-size: 15px;
  font-weight: 700;
}

.empty__description {
  font-size: 13px;
  color: var(--ff-text-3);
}
</style>
