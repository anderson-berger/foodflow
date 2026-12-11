<script setup lang="ts">
import { symRoundedArrowBack, symRoundedCloudOff } from '@quasar/extras/material-symbols-rounded';
// O montador do cardápio novo (spec 013, seção 9). As regras são do useSizedBuilder e do
// useAddMenuItem; a página só liga botões a elas.
import {
  computed,
  effectScope,
  onBeforeUnmount,
  onScopeDispose,
  shallowRef,
  watch,
  type ComponentPublicInstance,
} from 'vue';
import { useQuasar } from 'quasar';
import { useRoute, useRouter } from 'vue-router';
import CartDock from '../../cart/components/CartDock.vue';
import StoreNotFoundPage from '../../../pages/StoreNotFoundPage.vue';
import BuilderSteps from '../../pizza-builder/components/BuilderSteps.vue';
import FractionChooser from '../../pizza-builder/components/FractionChooser.vue';
import MenuOptionGroup from '../../menu/components/MenuOptionGroup.vue';
import MenuBuilderFooter from '../components/MenuBuilderFooter.vue';
import MenuBuilderSummary from '../components/MenuBuilderSummary.vue';
import MenuPartPicker from '../components/MenuPartPicker.vue';
import MenuRemovePartsDialog from '../components/MenuRemovePartsDialog.vue';
import MenuSizePicker from '../components/MenuSizePicker.vue';
import {
  productOf,
  useAddMenuItem,
  useSizedBuilder,
  useStorefrontStore,
  type AddMenuItem,
  type MenuGroup,
  type SizedBuilder,
} from '@foodflow/store-core';
import UiButton from '../../../ui/UiButton.vue';
import UiEmpty from '../../../ui/UiEmpty.vue';
import UiIconButton from '../../../ui/UiIconButton.vue';

const storefront = useStorefrontStore();
const $q = useQuasar();
const route = useRoute();
const router = useRouter();

const builder = shallowRef<SizedBuilder | null>(null);
const adder = shallowRef<AddMenuItem | null>(null);
// O builder nasce dentro de um watcher: o escopo garante que ele morra com a página.
const scope = effectScope();
onScopeDispose(() => scope.stop());
/** O passo fica aqui, e não na URL: recarregar a página perde as escolhas de qualquer jeito. */
const step = shallowRef<1 | 2>(1);
const pending = shallowRef<{ sizeId: string; mustRemove: number } | null>(null);

watch(
  () => storefront.menu,
  (menu) => {
    if (!menu || builder.value) return;
    // Sem produto, ou com um produto que não existe ou não tem grade, não há o que montar.
    const productId = typeof route.query.produto === 'string' ? route.query.produto : '';
    const found = productOf(menu, productId);
    if (!found?.grid) {
      void router.replace('/');
      return;
    }
    scope.run(() => {
      const created = useSizedBuilder(
        computed(() => storefront.menu!),
        productId,
      );
      adder.value = useAddMenuItem(created);
      builder.value = created;
    });
  },
  { immediate: true },
);

const grid = computed(() => builder.value?.grid.value ?? null);
const hasPart = computed(() => (builder.value?.parts.value.length ?? 0) > 0);

// O cardápio recarregado pode tirar todas as partes: sem parte, não há passo 2.
watch(hasPart, (value) => {
  if (!value) step.value = 1;
});

const priceCents = computed(() => {
  const result = builder.value?.result.value;
  return result?.ok ? result.quote.unitPriceCents : null;
});

const pendingSize = computed(() =>
  grid.value?.sizes.find((size) => size.id === pending.value?.sizeId),
);

const partNames = computed(() =>
  (builder.value?.parts.value ?? []).map(
    (id) => (storefront.menu && productOf(storefront.menu, id)?.product.name) ?? '',
  ),
);

/** Um grupo sem opções não tem o que mostrar. */
const groups = computed<MenuGroup[]>(() =>
  (builder.value?.groups.value ?? []).filter((group) => group.items.length > 0),
);
/** Sem grupo, não há passo 2: o "Adicionar" já vem no passo 1. */
const hasStep2 = computed(() => groups.value.length > 0);

const chosen = computed<ReadonlySet<string>>(
  () => new Set(builder.value?.options.value.keys() ?? []),
);

function priceOf(item: MenuGroup['items'][number]): number {
  const sizeId = builder.value?.sizeId.value;
  return item.prices.find((price) => price.sizeId === sizeId)?.priceCents ?? 0;
}

function selectSize(sizeId: string) {
  const result = builder.value!.requestSize(sizeId);
  if (!result.ok) pending.value = { sizeId, mustRemove: result.mustRemove };
}

function confirmSize(positions: number[]) {
  builder.value!.applySize(pending.value!.sizeId, positions);
  pending.value = null;
}

const sending = computed(() => adder.value?.status.value === 'sending');
const message = computed(() => adder.value?.message.value);

const onLastStep = computed(() => step.value === 2 || !hasStep2.value);

async function advance() {
  if (!onLastStep.value) {
    step.value = 2;
    return;
  }
  if ((await adder.value!.add()) === 'added') await router.push('/');
}

/** A altura do rodapé fixo, para a página reservar o espaço (no desktop o rodapé não é fixo). */
const footerHeight = shallowRef(96);
const observer =
  typeof ResizeObserver === 'undefined'
    ? null
    : new ResizeObserver((entries) => {
        const height = entries[0]?.target.getBoundingClientRect().height;
        if (height) footerHeight.value = Math.ceil(height);
      });
let observed: Element | null = null;
function footerRef(instance: Element | ComponentPublicInstance | null) {
  const element: unknown = instance && '$el' in instance ? instance.$el : instance;
  if (element === observed) return;
  if (observed) observer?.unobserve(observed);
  observed = element instanceof Element ? element : null;
  if (observed) observer?.observe(observed);
}
onBeforeUnmount(() => observer?.disconnect());

/** O erro da loja recarrega tudo; o do cardápio novo, só ele. */
async function retry() {
  if (storefront.status === 'error') return storefront.load();
  try {
    await storefront.reloadMenu();
  } catch {
    // A tela segue no aviso.
  }
}

void storefront.load();
</script>

<template>
  <StoreNotFoundPage v-if="storefront.status === 'not-found'" />

  <main
    v-else-if="storefront.status === 'error' || (storefront.status === 'ready' && !storefront.menu)"
    class="builder__state"
  >
    <div role="alert">
      <UiEmpty
        :level="1"
        :icon="symRoundedCloudOff"
        title="Algo deu errado"
        text="Não foi possível carregar a loja."
      >
        <template #action>
          <UiButton @click="retry">Tentar de novo</UiButton>
        </template>
      </UiEmpty>
    </div>
  </main>

  <main
    v-else-if="builder && grid && storefront.store && storefront.menu"
    class="builder"
    :style="{ '--builder-footer-height': `${footerHeight}px` }"
  >
    <header class="builder__top">
      <div class="builder__bar">
        <UiIconButton :icon="symRoundedArrowBack" label="Voltar" @click="router.push('/')" />
        <div class="builder__heading">
          <p class="builder__store">{{ storefront.store.storeName }}</p>
          <h1 class="builder__title">Monte sua {{ grid.name.toLowerCase() }}</h1>
        </div>
      </div>
    </header>

    <div class="builder__grid">
      <MenuBuilderSummary class="builder__summary" :menu="storefront.menu" :builder="builder" />

      <div class="builder__main">
        <BuilderSteps
          :step="step"
          :second-disabled="!hasPart"
          :labels="[`1 · Tamanho e ${grid.partLabelPlural}`, '2 · Opções']"
          @select="step = $event"
        />

        <div v-if="step === 1" class="builder__step">
          <MenuSizePicker
            class="builder__sizes"
            :grid="grid"
            :selected-id="builder.sizeId.value"
            @select="selectSize"
          />
          <MenuPartPicker :menu="storefront.menu" :builder="builder" />
        </div>
        <div v-else class="builder__step">
          <MenuOptionGroup
            v-for="group in groups"
            :key="group.id"
            :group="group"
            :chosen="chosen"
            :price-of="priceOf"
            @toggle="builder.toggleOption($event)"
          >
            <template #after="{ item, chosen: isChosen }">
              <FractionChooser
                v-if="isChosen && group.allowPerPart && partNames.length > 1"
                :option-name="item.name"
                :whole-label="`${grid.name} inteira`"
                :part-label="grid.partLabel"
                :flavor-names="partNames"
                :positions="builder.options.value.get(item.id) ?? null"
                @change="builder.setOptionParts(item.id, $event)"
              />
            </template>
          </MenuOptionGroup>
        </div>

        <MenuBuilderFooter
          :ref="footerRef"
          :label="onLastStep ? 'Adicionar' : 'Continuar'"
          :base-name="grid.name"
          :show-parts="step === 2"
          :breakdown="builder.breakdown.value"
          :price-cents="priceCents"
          :disabled="!onLastStep ? !hasPart : priceCents === null"
          :disabled-reason="
            !hasPart ? `Escolha um ${grid.partLabel}` : 'Escolha as opções obrigatórias'
          "
          :loading="sending"
          :message="message"
          @action="advance"
        />
      </div>
      <div v-if="$q.screen.width >= 1280" class="builder__cart"><CartDock :bar="false" /></div>
    </div>

    <MenuRemovePartsDialog
      v-if="pending && pendingSize"
      :grid="grid"
      :size="pendingSize"
      :part-names="partNames"
      :must-remove="pending.mustRemove"
      @confirm="confirmSize"
      @cancel="pending = null"
    />
  </main>

  <!-- idle e loading -->
  <main v-else class="builder">
    <div class="builder__loading" role="status" aria-busy="true" aria-label="Carregando">
      <span class="builder__skeleton-pizza"></span>
      <span class="builder__skeleton-lines">
        <span class="builder__skeleton-line"></span>
        <span class="builder__skeleton-line"></span>
        <span class="builder__skeleton-line builder__skeleton-line--short"></span>
      </span>
    </div>
  </main>
</template>

<style scoped>
.builder {
  box-sizing: border-box;
  /* No celular, o espaço do rodapé fixo. */
  padding-bottom: var(--builder-footer-height, 96px);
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

/* No celular, "summary main"; no desktop, a coluna da sacola vem depois. */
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
  .builder {
    padding-bottom: var(--ff-space-6);
  }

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

/* Decisão 129: a sacola só entra no montador a partir de 1280 px, com 3 colunas. */
@media (min-width: 1280px) {
  .builder__grid {
    grid-template-columns: 360px 1fr 360px;
    grid-template-areas: 'summary main cart';
  }

  /* A coluna estica até o fim da grade: o aside gruda dentro dela. */
  .builder__cart {
    grid-area: cart;
  }
}
</style>
