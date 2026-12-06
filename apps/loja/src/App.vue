<template>
  <router-view />
  <UiToastHost />
</template>

<script setup lang="ts">
import { DEFAULT_THEME } from '@foodflow/contracts';
import { deriveTheme, useStorefrontStore } from '@foodflow/store-core';
import { watch } from 'vue';
import { applyTheme } from './modules/store/applyTheme';
import UiToastHost from './ui/UiToastHost.vue';

const storefront = useStorefrontStore();

watch(
  () => storefront.store?.appearance.theme,
  (theme) => applyTheme(deriveTheme(theme ?? DEFAULT_THEME)),
  { immediate: true },
);
</script>
