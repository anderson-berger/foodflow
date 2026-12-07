<script setup lang="ts">
import { symRoundedArrowBack, symRoundedCloudOff } from '@quasar/extras/material-symbols-rounded';
// O montador (spec 001, 001c, itens 2 a 6). As regras são do usePizzaBuilder.
import { computed, effectScope, onScopeDispose, shallowRef, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import StoreNotFoundPage from '../../../pages/StoreNotFoundPage.vue';
import BuilderFooter from '../components/BuilderFooter.vue';
import BuilderSteps from '../components/BuilderSteps.vue';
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
import UiButton from '../../../ui/UiButton.vue';
import UiEmpty from '../../../ui/UiEmpty.vue';
import UiIconButton from '../../../ui/UiIconButton.vue';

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

      <q-page v-else-if="storefront.status === 'error'" class="builder__state">
        <div role="alert">
          <UiEmpty
            :level="1"
            :icon="symRoundedCloudOff"
            title="Algo deu errado"
            text="Não foi possível carregar a loja."
          >
            <template #action>
              <UiButton @click="storefront.load">Tentar de novo</UiButton>
            </template>
          </UiEmpty>
        </div>
      </q-page>

      <q-page v-else-if="builder && storefront.store && storefront.catalog" class="builder">
        <header class="builder__top">
          <div class="builder__bar">
            <UiIconButton :icon="symRoundedArrowBack" label="Voltar" @click="router.push('/')" />
            <div class="builder__heading">
              <p class="builder__store">{{ storefront.store.storeName }}</p>
              <h1 class="builder__title">Monte sua pizza</h1>
            </div>
          </div>
        </header>

        <div class="builder__grid">
          <BuilderSummary
            class="builder__summary"
            :catalog="storefront.catalog"
            :builder="builder"
          />

          <div class="builder__main">
            <BuilderSteps :step="step" :second-disabled="!hasFlavor" @select="step = $event" />

            <div v-if="step === 1" class="builder__step">
              <SizePicker
                class="builder__sizes"
                :sizes="storefront.catalog.sizes"
                :selected-id="builder.sizeId.value"
                @select="selectSize"
              />
              <FlavorPicker :catalog="storefront.catalog" :builder="builder" />
            </div>
            <div v-else class="builder__step">
              <OptionGroupPicker
                v-for="group in optionGroups"
                :key="group.id"
                :group="group"
                :builder="builder"
                :flavor-names="flavorNames"
              />
            </div>
          </div>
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
      <q-page v-else class="builder">
        <div class="builder__loading" role="status" aria-busy="true" aria-label="Carregando">
          <span class="builder__skeleton-pizza"></span>
          <span class="builder__skeleton-lines">
            <span class="builder__skeleton-line"></span>
            <span class="builder__skeleton-line"></span>
            <span class="builder__skeleton-line builder__skeleton-line--short"></span>
          </span>
        </div>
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
  box-sizing: border-box;
}

.builder__state {
  box-sizing: border-box;
  max-width: 480px;
  margin: 0 auto;
  padding: var(--ff-space-7) var(--ff-space-4) 0;
}

/* Topo fixo: 56 px, fundo surface e borda embaixo. */
.builder__top {
  position: sticky;
  top: 0;
  z-index: 2;
  border-bottom: 1px solid var(--ff-line);
  background: var(--ff-surface);
}

.builder__bar {
  display: flex;
  align-items: center;
  gap: var(--ff-space-2);
  box-sizing: border-box;
  max-width: 1200px;
  height: 56px;
  margin: 0 auto;
  padding: 0 var(--ff-space-4);
}

.builder__heading {
  min-width: 0;
  overflow-wrap: anywhere;
}

.builder__store {
  margin: 0;
  color: var(--ff-ink-2);
  font-size: 14px;
  line-height: 16px;
}

.builder__title {
  margin: 0;
  font-family: var(--ff-font-display);
  font-size: 22px;
  font-weight: 700;
  line-height: 28px;
}

.builder__message {
  background: var(--ff-saffron);
  color: var(--ff-ink);
}

/* "summary main": a coluna do carrinho entra depois, na loja/carrinho. */
.builder__grid {
  display: grid;
  grid-template-areas: 'summary' 'main';
  box-sizing: border-box;
  max-width: 1200px;
  margin: 0 auto;
}

.builder__summary {
  grid-area: summary;
  /* Abaixo do topo; acima dos botões da lista, que rola por baixo. */
  position: sticky;
  top: 56px;
  z-index: 1;
}

.builder__main {
  grid-area: main;
  min-width: 0;
  padding: var(--ff-space-4);
}

.builder__step {
  margin-top: var(--ff-space-4);
}

.builder__sizes {
  margin-bottom: var(--ff-space-4);
}

.builder__loading {
  display: flex;
  align-items: center;
  gap: var(--ff-space-4);
  max-width: 1200px;
  margin: 0 auto;
  padding: var(--ff-space-4);
  animation: builder-pulse 1.4s ease-in-out infinite;
}

.builder__skeleton-pizza {
  flex: none;
  width: 160px;
  height: 160px;
  border-radius: 50%;
  background: var(--ff-surface-sunken);
}

.builder__skeleton-lines {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: var(--ff-space-2);
}

.builder__skeleton-line {
  height: 14px;
  border-radius: var(--ff-radius-xs);
  background: var(--ff-surface-sunken);
}

.builder__skeleton-line--short {
  width: 60%;
}

@keyframes builder-pulse {
  50% {
    opacity: 0.6;
  }
}

@media (prefers-reduced-motion: reduce) {
  .builder__loading {
    animation: none;
  }
}

@media (min-width: 1024px) {
  .builder__bar {
    padding: 0 var(--ff-space-6);
  }

  .builder__grid {
    grid-template-columns: 360px 1fr;
    grid-template-areas: 'summary main';
    gap: var(--ff-space-6);
    padding: var(--ff-space-5) var(--ff-space-6) 0;
  }

  .builder__summary {
    top: 72px;
    align-self: start;
  }

  .builder__main {
    padding: 0;
  }
}
</style>
