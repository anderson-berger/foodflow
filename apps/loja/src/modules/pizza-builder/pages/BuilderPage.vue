<!-- Só o esqueleto: o montador entra na T09. -->
<template>
  <q-layout>
    <q-page-container>
      <q-page class="builder q-pa-md">
        <router-link to="/">Voltar</router-link>
        <h1 class="builder__title">Monte sua pizza</h1>
      </q-page>
    </q-page-container>
  </q-layout>
</template>

<style scoped>
.builder {
  max-width: 640px;
  margin: 0 auto;
}

.builder a {
  color: var(--ff-color-primary);
}

.builder__title {
  font-size: 1.5rem;
  font-weight: 700;
  line-height: 1.25;
}
</style>
