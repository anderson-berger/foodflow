<script setup lang="ts">
// O selo de tudo o que está esgotado na loja (spec 004, D6).
</script>

<template>
  <span class="soldout">Esgotado hoje</span>
</template>

<style scoped>
.soldout {
  flex: 0 0 auto;
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--ff-color-soldout-background);
  color: var(--ff-color-soldout-text);
  font-size: 0.7rem;
  font-weight: 700;
}
</style>
