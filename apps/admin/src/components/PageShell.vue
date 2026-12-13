<script setup lang="ts">
// A coluna de toda tela do admin: a largura toda que sobra do menu (decisões 161 e 189).
// Também dá ao cabeçalho o alvo do "Salvar" de cima (decisão 208).
import { provideSaveTarget } from './save-target';

provideSaveTarget();
</script>

<template>
  <q-page class="page-shell">
    <div class="page-shell__content">
      <slot />
    </div>
  </q-page>
</template>

<style scoped>
.page-shell {
  padding: 28px var(--ff-col-pad) 40px;
}

/* O FfCard `aside` muda de forma pela largura da coluna, não da janela. */
.page-shell__content {
  container: ff-page / inline-size;
}
</style>
