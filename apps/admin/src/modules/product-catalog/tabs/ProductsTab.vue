<script setup lang="ts">
import type { Product } from '@foodflow/contracts';
import { computed, ref } from 'vue';
import { api } from '../../../boot/api';
import { formatCents } from '../../pizza-catalog/money';
import ProductDialog from '../components/ProductDialog.vue';
import { moveDown, moveUp } from '../reorder';
import type { ProductCatalogState } from '../useProductCatalog';

const props = defineProps<{ state: ProductCatalogState }>();
const { catalog, saving, error, notice, canManage, save } = props.state;

const open = ref(false);
/** null: o diálogo está criando. */
const editingId = ref<string | null>(null);

const blocks = computed(() =>
  (catalog.value?.categories ?? []).map((category) => ({
    category,
    products: (catalog.value?.products ?? []).filter(
      (product) => product.categoryId === category.id,
    ),
  })),
);

function openDialog(product?: Product) {
  // Um aviso de uma ação anterior não é deste diálogo.
  error.value = null;
  notice.value = null;
  editingId.value = product?.id ?? null;
  open.value = true;
}

/** "R$ 6,00", ou "a partir de R$ 6,00" quando há mais de uma variação. */
function priceText(product: Product): string {
  const active = product.variants.filter((variant) => variant.active);
  const list = active.length > 0 ? active : product.variants;
  if (list.length === 0) return '';
  const cheapest = formatCents(Math.min(...list.map((variant) => variant.priceCents)));
  return list.length > 1 ? `a partir de ${cheapest}` : cheapest;
}

const move = (categoryId: string, ids: string[]) =>
  save(() => api.reorderProducts(categoryId, ids));
</script>

<template>
  <div v-if="canManage" class="row items-center justify-end q-gutter-sm q-mb-md">
    <span v-if="catalog?.categories.length === 0" class="text-grey-8">
      Crie uma categoria antes
    </span>
    <q-btn
      color="primary"
      icon="add"
      label="Novo produto"
      :disable="catalog?.categories.length === 0"
      @click="openDialog()"
    />
  </div>

  <p v-if="catalog?.categories.length === 0">Nenhuma categoria cadastrada.</p>
  <div v-for="{ category, products } in blocks" :key="category.id" class="q-mb-lg">
    <div class="text-subtitle1 text-weight-medium">
      {{ category.name }}<span v-if="!category.active" class="text-grey-7"> (inativa)</span>
    </div>
    <p v-if="products.length === 0" class="text-grey-8">Nenhum produto nesta categoria.</p>
    <q-list v-else bordered separator>
      <q-item
        v-for="(product, index) in products"
        :key="product.id"
        clickable
        @click="openDialog(product)"
      >
        <q-item-section>
          <q-item-label>{{ product.name }}</q-item-label>
          <q-item-label caption>{{ priceText(product) }}</q-item-label>
        </q-item-section>
        <q-item-section side>
          <div class="row no-wrap q-gutter-xs">
            <q-badge v-if="!product.active" color="grey-7" label="Inativo" />
            <q-badge v-if="product.featured" color="orange" label="Destaque" />
          </div>
        </q-item-section>
        <q-item-section v-if="canManage" side @click.stop>
          <div class="row no-wrap">
            <q-btn
              flat
              round
              dense
              icon="arrow_upward"
              :aria-label="`Subir ${product.name}`"
              :disable="saving || index === 0"
              @click="
                move(
                  category.id,
                  moveUp(
                    products.map((entry) => entry.id),
                    index,
                  ),
                )
              "
            />
            <q-btn
              flat
              round
              dense
              icon="arrow_downward"
              :aria-label="`Descer ${product.name}`"
              :disable="saving || index === products.length - 1"
              @click="
                move(
                  category.id,
                  moveDown(
                    products.map((entry) => entry.id),
                    index,
                  ),
                )
              "
            />
          </div>
        </q-item-section>
      </q-item>
    </q-list>
  </div>

  <ProductDialog v-model="open" v-model:product-id="editingId" :state="state" />
</template>
