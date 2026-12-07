<script setup lang="ts">
// O topo da página da loja: capa, logo ou sigla, nome e status (spec 003, 7.1).
import { computed } from 'vue';
import UiStatus from '../../../ui/UiStatus.vue';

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
    <img
      v-if="coverUrl"
      class="header__cover"
      :src="coverUrl"
      alt=""
      width="1200"
      height="240"
      fetchpriority="high"
      loading="eager"
    />
    <div v-else class="header__cover header__cover--gradient"></div>
    <div class="header__body">
      <img
        v-if="logoUrl"
        class="header__logo"
        :src="logoUrl"
        alt=""
        width="96"
        height="96"
        data-logo
      />
      <span v-else class="header__initials" aria-hidden="true">{{ initials }}</span>
      <div class="header__title">
        <h1 class="header__name" tabindex="-1">{{ storeName }}</h1>
        <UiStatus :open="isOpen">{{ statusText }}</UiStatus>
      </div>
    </div>
  </header>
</template>

<style scoped>
.header__cover {
  display: block;
  width: calc(100% + 2 * var(--ff-space-4));
  height: 144px;
  margin: 0 calc(-1 * var(--ff-space-4));
  object-fit: cover;
}
.header__cover--gradient {
  background: linear-gradient(180deg, var(--ff-primary-soft), var(--ff-background));
}
.header__body {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--ff-space-2);
}
.header__logo,
.header__initials {
  position: relative;
  display: flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 72px;
  height: 72px;
  margin-top: -36px;
  box-sizing: border-box;
  border: 4px solid var(--ff-surface);
  border-radius: var(--ff-radius-lg);
  box-shadow: var(--ff-shadow-sm);
  object-fit: cover;
}
.header__initials {
  background: var(--ff-primary);
  color: var(--ff-on-primary);
  font-family: var(--ff-font-display);
  font-size: 28px;
  font-weight: 700;
}
.header__title {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--ff-space-2);
  /* Sem isto, um nome comprido alargaria a página em telas estreitas. */
  min-width: 0;
  max-width: 100%;
}
.header__name {
  margin: 0;
  color: var(--ff-ink);
  font-family: var(--ff-font-display);
  font-size: 28px;
  font-weight: 800;
  line-height: 32px;
  overflow-wrap: anywhere;
}
@media (min-width: 1024px) {
  .header__cover {
    width: 100%;
    height: 240px;
    margin: 0;
    border-radius: var(--ff-radius-xl);
  }
  .header__logo,
  .header__initials {
    width: 96px;
    height: 96px;
    margin-top: -48px;
  }
  .header__initials {
    font-size: 36px;
  }
  .header__title {
    flex-direction: row;
    align-items: baseline;
    gap: var(--ff-space-4);
    width: 100%;
  }
  .header__name {
    font-size: 40px;
    line-height: 44px;
  }
}
</style>
