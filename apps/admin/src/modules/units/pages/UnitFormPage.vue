<script setup lang="ts">
// Criar e editar os dados da unidade. Horários, entrega e pagamento ficam nas telas de Loja.
import { useRouter } from 'vue-router';
import PageHeader from '../../../components/PageHeader.vue';
import PageShell from '../../../components/PageShell.vue';
import UnitDataForm from '../components/UnitDataForm.vue';

/** O :id da rota; ausente em /loja/unidades/nova. */
const props = defineProps<{ id?: string }>();

const router = useRouter();
</script>

<template>
  <PageShell narrow>
    <PageHeader eyebrow="Loja" :title="props.id ? 'Editar unidade' : 'Nova unidade'" />
    <UnitDataForm
      :id="props.id"
      cancel-to="/loja/unidades"
      @saved="router.push('/loja/unidades')"
    />
  </PageShell>
</template>
