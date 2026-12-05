<script setup lang="ts">
// O topo da página da loja: sigla, nome e o estado da unidade principal (spec 001, 001c, item 1).
import { computed } from 'vue';

const props = defineProps<{
  storeName: string;
  isOpen: boolean;
  statusText: string;
  logoUrl?: string | null;
  coverUrl?: string | null;
}>();

/** As iniciais das duas primeiras palavras: "Forno Alto" → "FA". */
const initials = computed(() =>
  props.storeName
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    // Array.from, e não [0]: um caractere fora do plano básico não pode ser cortado ao meio.
    .map((word) => Array.from(word)[0] ?? '')
    .join('')
    .toLocaleUpperCase('pt-BR'),
);
</script>

<template>
  <header class="header">
    <img v-if="coverUrl" class="header__cover" :src="coverUrl" alt="" width="800" height="300" />
    <div class="header__row">
      <img v-if="logoUrl" class="header__logo" :src="logoUrl" alt="" width="56" height="56" />
      <span v-else class="header__initials" aria-hidden="true">{{ initials }}</span>
      <div class="header__text">
        <h1 class="header__name">{{ storeName }}</h1>
        <span :class="['header__status', isOpen ? 'header__status--open' : '']">
          {{ statusText }}
        </span>
      </div>
    </div>
  </header>
</template>

<style scoped>
.header {
  background: var(--ff-color-header);
}

.header__row {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 20px 16px;
}

.header__cover {
  display: block;
  width: 100%;
  height: auto;
  aspect-ratio: 8 / 3;
  object-fit: cover;
}

.header__logo {
  flex: 0 0 auto;
  width: 56px;
  height: 56px;
  border-radius: 16px;
  object-fit: cover;
}

.header__initials {
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  justify-content: center;
  width: 56px;
  height: 56px;
  border-radius: 16px;
  background: var(--ff-color-primary);
  color: var(--ff-color-on-primary);
  font-size: 1.25rem;
  font-weight: 700;
}

.header__text {
  /* Sem isto, um nome comprido alargaria a página em telas estreitas. */
  min-width: 0;
  overflow-wrap: anywhere;
}

.header__name {
  margin: 0 0 6px;
  font-size: 1.5rem;
  font-weight: 700;
  line-height: 1.25;
}

.header__status {
  display: inline-block;
  padding: 4px 10px;
  border-radius: 999px;
  background: var(--ff-color-closed-background);
  color: var(--ff-color-closed-text);
  font-size: 0.85rem;
  font-weight: 500;
}

.header__status--open {
  background: var(--ff-color-open-background);
  color: var(--ff-color-open-text);
}
</style>
