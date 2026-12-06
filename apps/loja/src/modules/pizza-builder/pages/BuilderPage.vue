<script setup lang="ts">
import { symRoundedArrowBack } from '@quasar/extras/material-symbols-rounded';
// O montador (spec 001, 001c, itens 2 a 6). As regras são do usePizzaBuilder.
import { computed, effectScope, onScopeDispose, shallowRef, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import StoreNotFoundPage from '../../../pages/StoreNotFoundPage.vue';
import BuilderFooter from '../components/BuilderFooter.vue';
import BuilderSummary from '../components/BuilderSummary.vue';
import FlavorPicker from '../components/FlavorPicker.vue';
import OptionGroupPicker from '../components/OptionGroupPicker.vue';
import RemoveFractionsDialog from '../components/RemoveFractionsDialog.vue';
import SizePicker from '../components/SizePicker.vue';
import {
  useAddToCart,
  usePizzaBuilder,
  useStorefrontStore,
  type AddToCart,
  type PizzaBuilder,
} from '@foodflow/store-core';

const storefront = useStorefrontStore();
const route = useRoute();
const router = useRouter();

const builder = shallowRef<PizzaBuilder | null>(null);
const addToCart = shallowRef<AddToCart | null>(null);
// O builder nasce dentro de um watcher: o escopo garante que ele morra com a página.
const scope = effectScope();
onScopeDispose(() => scope.stop());
/** O passo fica aqui, e não na URL: recarregar a página perde as escolhas de qualquer jeito. */
const step = shallowRef<1 | 2>(1);
const pending = shallowRef<{ sizeId: string; mustRemove: number } | null>(null);

watch(
  () => storefront.catalog,
  (catalog) => {
    if (!catalog || builder.value) return;
    if (catalog.sizes.length === 0) {
      void router.replace('/');
      return;
    }
    const flavorId = typeof route.query.sabor === 'string' ? route.query.sabor : undefined;
    scope.run(() => {
      const created = usePizzaBuilder(
        computed(() => storefront.catalog!),
        flavorId,
      );
      addToCart.value = useAddToCart(created);
      builder.value = created;
    });
  },
  { immediate: true },
);

const hasFlavor = computed(() => (builder.value?.fractions.value.length ?? 0) > 0);

// O cardápio recarregado pode tirar todos os sabores: sem sabor, não há passo 2.
watch(hasFlavor, (value) => {
  if (!value) step.value = 1;
});

const priceCents = computed(() => {
  const result = builder.value?.result.value;
  return result?.ok ? result.quote.unitPriceCents : null;
});

const pendingSize = computed(() =>
  storefront.catalog?.sizes.find((size) => size.id === pending.value?.sizeId),
);

const flavorNames = computed(() =>
  (builder.value?.fractions.value ?? []).map(
    (id) => storefront.catalog?.flavors.find((flavor) => flavor.id === id)?.name ?? '',
  ),
);

/** Um grupo sem opções não tem o que mostrar. */
const optionGroups = computed(() =>
  (storefront.catalog?.optionGroups ?? []).filter((group) => group.items.length > 0),
);

function selectSize(sizeId: string) {
  const result = builder.value!.requestSize(sizeId);
  if (!result.ok) pending.value = { sizeId, mustRemove: result.mustRemove };
}

function confirmSize(positions: number[]) {
  builder.value!.applySize(pending.value!.sizeId, positions);
  pending.value = null;
}

const sending = computed(() => addToCart.value?.status.value === 'sending');
const message = computed(() => addToCart.value?.message.value);

async function advance() {
  if (step.value === 1) {
    step.value = 2;
    return;
  }
  if ((await addToCart.value!.add()) === 'added') await router.push('/');
}

void storefront.load();
</script>

<template>
  <!-- O F maiúsculo fixa o rodapé na tela; sem isso, ele fica no fim da página. -->
  <q-layout view="hhh lpr fFf">
    <q-page-container>
      <StoreNotFoundPage v-if="storefront.status === 'not-found'" />

      <q-page
        v-else-if="storefront.status === 'error'"
        class="column flex-center text-center q-pa-lg"
      >
        <p role="alert">Não foi possível carregar a loja.</p>
        <q-btn color="primary" label="Tentar de novo" @click="storefront.load" />
      </q-page>

      <q-page v-else-if="builder && storefront.store && storefront.catalog" class="builder">
        <header class="builder__top">
          <q-btn flat round dense :icon="symRoundedArrowBack" aria-label="Voltar" to="/" />
          <div class="builder__heading">
            <p class="builder__store">{{ storefront.store.storeName }}</p>
            <h1 class="builder__title">Monte sua pizza</h1>
          </div>
        </header>

        <BuilderSummary class="builder__summary" :catalog="storefront.catalog" :builder="builder" />

        <q-tabs v-model="step" class="steps" align="justify" no-caps indicator-color="transparent">
          <q-tab :name="1" label="1 · Tamanho e sabores" />
          <q-tab :name="2" label="2 · Borda e adicionais" :disable="!hasFlavor" />
        </q-tabs>

        <div v-if="step === 1" class="q-pa-md">
          <SizePicker
            class="q-mb-md"
            :sizes="storefront.catalog.sizes"
            :selected-id="builder.sizeId.value"
            @select="selectSize"
          />
          <FlavorPicker :catalog="storefront.catalog" :builder="builder" />
        </div>
        <div v-else class="q-pa-md">
          <OptionGroupPicker
            v-for="group in optionGroups"
            :key="group.id"
            :group="group"
            :builder="builder"
            :flavor-names="flavorNames"
          />
        </div>

        <RemoveFractionsDialog
          v-if="pending && pendingSize"
          :size="pendingSize"
          :flavor-names="flavorNames"
          :must-remove="pending.mustRemove"
          @confirm="confirmSize"
          @cancel="pending = null"
        />
      </q-page>

      <!-- idle e loading -->
      <q-page v-else class="flex flex-center">
        <q-spinner color="primary" size="3em" aria-label="Carregando" />
      </q-page>
    </q-page-container>
    <BuilderFooter
      v-if="builder"
      :breakdown="builder.breakdown.value"
      :price-cents="priceCents"
      :label="step === 1 ? 'Continuar' : 'Adicionar'"
      :disabled="step === 1 ? !hasFlavor : priceCents === null"
      :loading="sending"
      @action="advance"
    >
      <q-banner v-if="message" class="builder__message q-mb-sm" dense rounded role="alert">
        {{ message }}
      </q-banner>
    </BuilderFooter>
  </q-layout>
</template>

<style scoped>
.builder {
  max-width: 640px;
  margin: 0 auto;
}

.builder__top {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px 16px;
  background: var(--ff-color-header);
}

.builder__heading {
  min-width: 0;
  overflow-wrap: anywhere;
}

.builder__store {
  margin: 0;
  color: var(--ff-color-text-muted);
}

.builder__title {
  margin: 0;
  font-size: 1.25rem;
  font-weight: 700;
  line-height: 1.25;
}

.builder__message {
  background: var(--ff-color-badge-background);
  color: var(--ff-color-badge-text);
}

.builder__summary {
  position: sticky;
  top: 0;
  /* Acima dos botões da lista, que rola por baixo. */
  z-index: 1;
}

.steps {
  margin: 12px 16px 0;
}

/* Em 360 px os rótulos quebram em duas linhas, em vez de ganhar a seta de rolagem. */
.steps :deep(.q-tab) {
  flex: 1 1 0;
  min-width: 0;
  padding: 0 8px;
}

.steps :deep(.q-tab__label) {
  line-height: 1.25;
  text-align: center;
  white-space: normal;
}

.steps :deep(.q-tab--active) {
  border-radius: 8px;
  background: var(--ff-color-dark);
  color: var(--ff-color-on-dark);
}
</style>
