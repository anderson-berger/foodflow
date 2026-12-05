<template>
  <router-view />
</template>

<script setup lang="ts">
import { DEFAULT_THEME } from '@foodflow/contracts';
import { deriveTheme, useStorefrontStore } from '@foodflow/store-core';
import { watch } from 'vue';
import { applyTheme } from './modules/store/applyTheme';

const storefront = useStorefrontStore();

watch(
  () => storefront.store?.appearance.theme,
  (theme) => applyTheme(deriveTheme(theme ?? DEFAULT_THEME)),
  { immediate: true },
);
</script>
