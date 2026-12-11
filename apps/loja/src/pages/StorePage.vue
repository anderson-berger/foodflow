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
import CouponBanner from '../modules/store/components/CouponBanner.vue';
import ConditionsBar from '../modules/store/components/ConditionsBar.vue';
import HoursDialog from '../modules/store/components/HoursDialog.vue';
import StoreHeader from '../modules/store/components/StoreHeader.vue';
import StoreSkeleton from '../modules/store/components/StoreSkeleton.vue';
import StoreUnits from '../modules/store/components/StoreUnits.vue';
import CartDock from '../modules/cart/components/CartDock.vue';
import MenuFeatured from '../modules/menu/components/MenuFeatured.vue';
import MenuProductDialog from '../modules/menu/components/MenuProductDialog.vue';
import MenuSection from '../modules/menu/components/MenuSection.vue';
import {
  deliverySummary,
  featuredProducts,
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
/** As categorias com produto, na ordem do admin. */
const categories = computed(() =>
  (storefront.menu?.categories ?? []).filter((category) => category.products.length > 0),
);
const featured = computed(() => (storefront.menu ? featuredProducts(storefront.menu) : []));
/** O produto aberto na página do produto; null com ela fechada. */
const openProductId = shallowRef<string | null>(null);

/** As seções do cardápio na ordem da página; o id é o do h2 de cada uma. */
const tabs = computed(() => {
  const sections: { id: string; label: string }[] = [];
  if (featured.value.length > 0) sections.push({ id: 'featured-title', label: 'Destaques' });
  for (const category of categories.value) {
    sections.push({ id: `category-${category.id}`, label: category.name });
  }
  return sections;
});

/** Só os cards sem link emitem "open": o de grade com divisão já é um link para o montador. */
const open = (productId: string) => (openProductId.value = productId);

/** O cardápio novo pode falhar sozinho: a loja não sobe sem ele. */
async function reloadMenu() {
  try {
    await storefront.reloadMenu();
  } catch {
    // A tela segue no aviso; quem tentou de novo pode tentar mais uma vez.
  }
}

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
  <StoreNotFoundPage v-if="storefront.status === 'not-found'" />

  <main v-else-if="storefront.status === 'error'" class="store__state">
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
  </main>

  <main v-else-if="storefront.status === 'ready' && !storefront.menu" class="store__state">
    <div role="alert">
      <UiEmpty
        :level="1"
        :icon="symRoundedCloudOff"
        title="Algo deu errado"
        text="Não foi possível carregar o cardápio."
      >
        <template #action>
          <UiButton @click="reloadMenu">Tentar de novo</UiButton>
        </template>
      </UiEmpty>
    </div>
  </main>

  <main
    v-else-if="storefront.status === 'ready' && storefront.store && storefront.menu"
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
      <CouponBanner
        v-if="storefront.store.featuredCoupon"
        :coupon="storefront.store.featuredCoupon"
        class="store__coupon"
      />
    </div>
    <div class="store__body">
      <CategoryTabs :sections="tabs" />
      <MenuFeatured
        v-if="featured.length > 0"
        :menu="storefront.menu"
        :products="featured"
        @open="open"
      />
      <MenuSection
        v-for="(category, index) in categories"
        :key="category.id"
        :menu="storefront.menu"
        :category="category"
        :index="index"
        @open="open"
      />
      <StoreUnits :units="storefront.store.units" />
    </div>
    <div class="store__cart"><CartDock /></div>
    <MenuProductDialog
      :menu="storefront.menu"
      :product-id="openProductId"
      @close="openProductId = null"
    />
  </main>

  <!-- idle e loading -->
  <main v-else>
    <StoreSkeleton />
  </main>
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

.store__coupon {
  margin-top: var(--ff-space-4);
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
