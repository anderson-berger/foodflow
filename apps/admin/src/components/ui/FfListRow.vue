<script setup lang="ts">
// Linha de lista: foto (ou ícone), título, linha de baixo, selos e ações.
// Com `@click` na linha, ela inteira é um botão para o teclado, com o título como nome.
import { useAttrs } from 'vue';

defineProps<{
  title: string;
  subtitle?: string | undefined;
  photoUrl?: string | null;
  icon?: string | undefined;
}>();
const attrs = useAttrs();
const clickable = () => typeof attrs.onClick === 'function';
/** O clique chega pelo atributo: o teclado só o dispara. */
const press = (event: KeyboardEvent) => (event.currentTarget as HTMLElement).click();
</script>

<template>
  <div
    class="ff-row"
    :class="{ 'ff-row--click': clickable() }"
    :role="clickable() ? 'button' : undefined"
    :tabindex="clickable() ? 0 : undefined"
    :aria-label="clickable() ? title : undefined"
    @keydown.enter.self="press"
    @keydown.space.self.prevent="press"
  >
    <img v-if="photoUrl" :src="photoUrl" alt="" class="ff-row__photo" />
    <span v-else class="ff-row__photo ff-row__photo--empty">
      <q-icon v-if="icon" :name="icon" size="24px" aria-hidden="true" />
      <span class="sr-only">Sem foto</span>
    </span>
    <div class="ff-row__text">
      <div class="ff-row__title">{{ title }}</div>
      <div v-if="subtitle" class="ff-row__subtitle">{{ subtitle }}</div>
    </div>
    <div v-if="$slots.meta" class="ff-row__meta"><slot name="meta" /></div>
    <div v-if="$slots.actions" class="ff-row__actions" @click.stop @keydown.stop>
      <slot name="actions" />
    </div>
  </div>
</template>

<style scoped>
.ff-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 16px;
  align-items: center;
  padding: 14px 28px;
  border-top: 1px solid var(--ff-divider);
}

.ff-row:first-child {
  border-top: 0;
}

.ff-row--click {
  cursor: pointer;
}

.ff-row--click:hover {
  background: var(--ff-bg);
}

.ff-row--click:focus-visible {
  outline: 2px solid var(--ff-primary);
  outline-offset: -2px;
}

.ff-row__photo {
  display: inline-flex;
  flex: 0 0 56px;
  align-items: center;
  justify-content: center;
  width: 56px;
  height: 56px;
  object-fit: cover;
  border-radius: 14px;
}

.ff-row__photo--empty {
  color: var(--ff-primary);
  background: var(--ff-primary-soft);
}

.ff-row__text {
  flex: 1 1 200px;
  min-width: 0;
}

.ff-row__title {
  font-size: 16px;
  font-weight: 700;
}

.ff-row__subtitle {
  margin-top: 2px;
  overflow: hidden;
  font-size: 13px;
  color: var(--ff-text-3);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ff-row__meta {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}

.ff-row__actions {
  display: flex;
  gap: 8px;
  align-items: center;
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
  white-space: nowrap;
}

@media (max-width: 599px) {
  .ff-row {
    padding: 14px 18px;
  }

  .ff-row__text {
    flex-basis: calc(100% - 88px);
  }

  .ff-row__meta {
    flex-basis: 100%;
    padding-left: 72px;
  }

  .ff-row__actions {
    flex-basis: 100%;
    padding-left: 72px;
  }
}
</style>
