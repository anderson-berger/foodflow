<script setup lang="ts">
import {
  symRoundedCloudOff,
  symRoundedChevronRight,
  symRoundedReceiptLong,
} from '@quasar/extras/material-symbols-rounded';
import { QIcon, useQuasar } from 'quasar';
import { computed, onMounted, onUnmounted, shallowRef } from 'vue';
import ClosedBanner from '../modules/store/components/ClosedBanner.vue';
import CategoryTabs from '../modules/store/components/CategoryTabs.vue';
import ConditionsBar from '../modules/store/components/ConditionsBar.vue';
import HoursDialog from '../modules/store/components/HoursDialog.vue';
import StoreHeader from '../modules/store/components/StoreHeader.vue';
import StoreSkeleton from '../modules/store/components/StoreSkeleton.vue';
import StoreUnits from '../modules/store/components/StoreUnits.vue';
import CartDock from '../modules/cart/components/CartDock.vue';
import BuilderBanner from '../modules/pizza-builder/components/BuilderBanner.vue';
import FlavorMenuList from '../modules/pizza-builder/components/FlavorMenuList.vue';
import FeaturedList from '../modules/products/components/FeaturedList.vue';
import ProductDialog from '../modules/products/components/ProductDialog.vue';
import ProductSection from '../modules/products/components/ProductSection.vue';
import {
  deliverySummary,
  featuredItems,
  maxFlavorsOf,
  primaryUnit,
  statusText,
  useCartStore,
  useOpenOrder,
  useStorefrontStore,
} from '@foodflow/store-core';
import UiButton from '../ui/UiButton.vue';
import UiEmpty from '../ui/UiEmpty.vue';
import StoreNotFoundPage from './StoreNotFoundPage.vue';

const storefront = useStorefrontStore();
const openOrder = useOpenOrder();
const cart = useCartStore();
const $q = useQuasar();
/** No celular, a barra do carrinho cobre o fim da página: a página reserva o espaço dela. */
const barShown = computed(() => $q.screen.lt.md && cart.count > 0);

const main = computed(() => (storefront.store ? primaryUnit(storefront.store) : null));
const isOpen = computed(() => main.value?.status.open ?? false);
const headerText = computed(() =>
  main.value ? statusText(main.value.status, new Date()) : 'Fechada',
);
const hoursOpen = shallowRef(false);
const featured = computed(() => featuredItems(storefront.catalog, storefront.products));
/** O produto aberto no diálogo; null com o diálogo fechado. */
const openProductId = shallowRef<string | null>(null);
/** Zero sem tamanho ativo: aí nem o banner nem o cardápio de pizzas aparecem. */
const maxFlavors = computed(() => (storefront.catalog ? maxFlavorsOf(storefront.catalog) : 0));

/** As seções do cardápio na ordem da página; o id é o do h2 de cada uma. */
const tabs = computed(() => {
  const sections: { id: string; label: string }[] = [];
  if (storefront.products && featured.value.length > 0) {
    sections.push({ id: 'featured-title', label: 'Destaques' });
  }
  if (maxFlavors.value > 0 && storefront.catalog) {
    const categories = new Set(storefront.catalog.flavors.map((flavor) => flavor.category));
    if (categories.has('savory')) sections.push({ id: 'pizza-savory-title', label: 'Pizzas' });
    if (categories.has('sweet')) {
      sections.push({ id: 'pizza-sweet-title', label: 'Pizzas doces' });
    }
  }
  for (const category of storefront.products?.categories ?? []) {
    sections.push({ id: `category-${category.id}`, label: category.name });
  }
  return sections;
});

// O estado de aberta vem da API: a página só relê a loja de tempos em tempos.
const RELOAD_MS = 60_000;
let timer: ReturnType<typeof setInterval> | undefined;
onMounted(() => {
  void storefront.load();
  void openOrder.load();
  timer = setInterval(() => void storefront.reloadStore(), RELOAD_MS);
});
onUnmounted(() => clearInterval(timer));
</script>

<template>
  <!-- O F maiúsculo fixa o rodapé na tela; sem isso, ele fica no fim da página. -->
  <q-layout view="hhh lpr fFf">
    <q-page-container>
      <StoreNotFoundPage v-if="storefront.status === 'not-found'" />

      <q-page v-else-if="storefront.status === 'error'" class="store__state">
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

      <q-page
        v-else-if="storefront.status === 'ready' && storefront.store && storefront.catalog"
        class="store"
        :class="{ 'store--bar': barShown }"
      >
        <div class="store__top">
          <StoreHeader
            :store-name="storefront.store.storeName"
            :is-open="isOpen"
            :status-text="headerText"
            :logo-url="storefront.store.appearance.logoUrl"
            :cover-url="storefront.store.appearance.coverUrl"
          />
          <template v-if="main">
            <ConditionsBar :parts="deliverySummary(main)" @details="hoursOpen = true" />
            <ClosedBanner v-if="!main.status.open" />
            <router-link
              v-if="openOrder.open.value"
              class="store__track"
              :to="{ path: '/pedido', hash: `#${openOrder.open.value.token}` }"
            >
              <QIcon :name="symRoundedReceiptLong" size="24px" aria-hidden="true" />
              <span class="store__track-text">
                Acompanhar pedido #{{ openOrder.open.value.number }}
              </span>
              <QIcon :name="symRoundedChevronRight" size="24px" aria-hidden="true" />
            </router-link>
            <HoursDialog v-model="hoursOpen" :unit="main" />
          </template>
        </div>
        <div class="store__body">
          <CategoryTabs :sections="tabs" />
          <FeaturedList
            v-if="storefront.products && featured.length > 0"
            :items="featured"
            :products="storefront.products"
            :pizza="storefront.catalog"
            @open="openProductId = $event"
          />
          <template v-if="maxFlavors > 0">
            <BuilderBanner :max-flavors="maxFlavors" />
            <FlavorMenuList :catalog="storefront.catalog" />
          </template>
          <template v-if="storefront.products">
            <ProductSection
              v-for="(category, index) in storefront.products.categories"
              :key="category.id"
              :catalog="storefront.products"
              :category="category"
              :index="index"
              @open="openProductId = $event"
            />
          </template>
          <StoreUnits :units="storefront.store.units" />
        </div>
        <div class="store__cart"><CartDock /></div>
        <ProductDialog :product-id="openProductId" @close="openProductId = null" />
      </q-page>

      <!-- idle e loading -->
      <q-page v-else>
        <StoreSkeleton />
      </q-page>
    </q-page-container>
  </q-layout>
</template>

<style scoped>
.store {
  box-sizing: border-box;
  max-width: 1200px;
  margin: 0 auto;
  padding: 0 var(--ff-space-4);
}

.store--bar {
  padding-bottom: 80px;
}

.store__top {
  margin-bottom: var(--ff-space-5);
}

/* No celular o corpo ocupa a largura toda; no desktop, uma coluna de 816 px
   (1200 menos a coluna do carrinho de 360 px e o vão de 24 px). */
.store__body {
  padding-bottom: var(--ff-space-4);
}

.store__state {
  box-sizing: border-box;
  max-width: 480px;
  margin: 0 auto;
  padding: var(--ff-space-7) var(--ff-space-4) 0;
}

.store__track {
  display: flex;
  align-items: center;
  gap: var(--ff-space-3);
  min-height: 48px;
  margin-top: var(--ff-space-4);
  padding: var(--ff-space-2) var(--ff-space-4);
  border-radius: var(--ff-radius-md);
  background: var(--ff-primary-soft);
  color: var(--ff-ink);
  font-weight: 700;
  text-decoration: none;
}

.store__track-text {
  flex: 1;
}

@media (min-width: 1024px) {
  .store {
    display: grid;
    grid-template-columns: 1fr 360px;
    column-gap: var(--ff-space-6);
    align-items: start;
    padding: 0 var(--ff-space-6);
  }

  .store--bar {
    padding-bottom: 0;
  }

  .store__top {
    grid-column: 1 / -1;
  }

  .store__body {
    grid-column: 1;
    min-width: 0;
  }

  /* A coluna estica até o fim do corpo: o aside gruda dentro dela. */
  .store__cart {
    grid-column: 2;
    grid-row: 2;
    align-self: stretch;
  }
}
</style>
