<script setup lang="ts">
// A edição de um produto (spec 013, seção 8; spec 015). O formulário é o ProductForm; criar é
// um modal sobre Produtos (spec 017, decisão 192). Aqui fica a página e o "Sair sem salvar?".
import { computed, ref } from 'vue';
import { useRoute } from 'vue-router';
import LeaveDialog from '../../../components/LeaveDialog.vue';
import PageHeader from '../../../components/PageHeader.vue';
import PageShell from '../../../components/PageShell.vue';
import { useLeaveGuard } from '../../../composables/useLeaveGuard';
import ProductForm from '../components/ProductForm.vue';
import { useMenuConfig } from '../useMenuConfig';

const state = useMenuConfig();
const route = useRoute();
const productId = String(route.params.id);
const form = ref<{ dirty: boolean } | null>(null);

const title = computed(
  () => state.menu.value?.products.find((product) => product.id === productId)?.name ?? 'Produto',
);
const { leaveOpen, answer } = useLeaveGuard(computed(() => form.value?.dirty ?? false));
</script>

<template>
  <PageShell>
    <PageHeader :title="title" />
    <ProductForm ref="form" :state="state" :product-id="productId" />
    <LeaveDialog v-model="leaveOpen" @answer="answer" />
  </PageShell>
</template>
