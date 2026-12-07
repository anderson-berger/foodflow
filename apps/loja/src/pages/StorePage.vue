<script setup lang="ts">
import {
  symRoundedCloudOff,
  symRoundedChevronRight,
  symRoundedReceiptLong,
} from '@quasar/extras/material-symbols-rounded';
import { QIcon } from 'quasar';
import { computed, onMounted, onUnmounted, shallowRef } from 'vue';
import ClosedBanner from '../modules/store/components/ClosedBanner.vue';
import ConditionsBar from '../modules/store/components/ConditionsBar.vue';
import HoursDialog from '../modules/store/components/HoursDialog.vue';
import StoreHeader from '../modules/store/components/StoreHeader.vue';
import BuilderBanner from '../modules/pizza-builder/components/BuilderBanner.vue';
import CartBar from '../modules/pizza-builder/components/CartBar.vue';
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
  useOpenOrder,
  useStorefrontStore,
} from '@foodflow/store-core';
import UiButton from '../ui/UiButton.vue';
import UiEmpty from '../ui/UiEmpty.vue';
import StoreNotFoundPage from './StoreNotFoundPage.vue';

const storefront = useStorefrontStore();
const openOrder = useOpenOrder();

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

/** 10 ou 11 dígitos: (11) 3333-4444 ou (11) 98765-4321. */
const formatPhone = (phone: string) => phone.replace(/^(\d{2})(\d+)(\d{4})$/, '($1) $2-$3');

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
          <FeaturedList
            v-if="storefront.products && featured.length > 0"
            :items="featured"
            :products="storefront.products"
            @open="openProductId = $event"
          />
          <template v-if="maxFlavors > 0">
            <BuilderBanner :max-flavors="maxFlavors" />
            <FlavorMenuList :catalog="storefront.catalog" />
          </template>
          <template v-if="storefront.products">
            <ProductSection
              v-for="category in storefront.products.categories"
              :key="category.id"
              :catalog="storefront.products"
              :category="category"
              @open="openProductId = $event"
            />
          </template>

          <h2 class="store__title">Nossas unidades</h2>
          <p v-if="storefront.store.units.length === 0">Nenhuma unidade disponível no momento.</p>
          <ul v-else class="store__units">
            <li v-for="unit in storefront.store.units" :key="unit.id" class="unit">
              <div class="unit__header">
                <h2 class="unit__name">{{ unit.name }}</h2>
                <span :class="['unit__status', unit.isOpen ? 'unit__status--open' : '']">
                  {{ unit.isOpen ? 'Aberta agora' : 'Fechada' }}
                </span>
              </div>
              <p v-if="unit.addressLine" class="unit__detail">{{ unit.addressLine }}</p>
              <p v-if="unit.phone" class="unit__detail">
                <a :href="`tel:+55${unit.phone}`">{{ formatPhone(unit.phone) }}</a>
              </p>
            </li>
          </ul>
        </div>
        <ProductDialog :product-id="openProductId" @close="openProductId = null" />
      </q-page>

      <!-- idle e loading -->
      <q-page v-else class="flex flex-center">
        <q-spinner color="primary" size="3em" aria-label="Carregando" />
      </q-page>
    </q-page-container>
    <CartBar v-if="storefront.status === 'ready'" />
  </q-layout>
</template>

<style scoped>
.store {
  box-sizing: border-box;
  max-width: 1200px;
  margin: 0 auto;
  padding: 0 var(--ff-space-4);
}

.store__top {
  margin-bottom: var(--ff-space-5);
}

/* O corpo (cardápio e unidades) continua estreito até a loja/cardapio. */
.store__body {
  max-width: 640px;
  margin: 0 auto;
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
    padding: 0 var(--ff-space-6);
  }
}

.store__title {
  margin: 24px 0 12px;
  font-size: 1.25rem;
  font-weight: 700;
  line-height: 1.4;
}

.store__units {
  padding: 0;
  list-style: none;
}

.unit {
  margin-bottom: 12px;
  padding: 16px;
  border: 1px solid var(--ff-color-border);
  border-radius: 8px;
  background: var(--ff-color-surface);
  /* Um nome sem espaços não pode alargar a página. */
  overflow-wrap: anywhere;
}

.unit__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.unit__name {
  margin: 0;
  font-size: 1.15rem;
  font-weight: 500;
  line-height: 1.4;
}

.unit__status {
  flex-shrink: 0;
  padding: 4px 10px;
  border-radius: 999px;
  background: var(--ff-color-closed-background);
  color: var(--ff-color-closed-text);
  font-size: 0.85rem;
  font-weight: 500;
}

.unit__status--open {
  background: var(--ff-color-open-background);
  color: var(--ff-color-open-text);
}

.unit__detail {
  margin: 6px 0 0;
  color: var(--ff-color-text-muted);
}

.unit__detail a {
  color: inherit;
}
</style>
