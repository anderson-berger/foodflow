<script setup lang="ts">
import type { Product } from '@foodflow/contracts';
import { computed, ref } from 'vue';
import { api } from '../../../boot/api';
import EmptyState from '../../../components/EmptyState.vue';
import FfButton from '../../../components/ui/FfButton.vue';
import FfCard from '../../../components/ui/FfCard.vue';
import FfListRow from '../../../components/ui/FfListRow.vue';
import FfTag from '../../../components/ui/FfTag.vue';
import ProductDialog from '../components/ProductDialog.vue';
import { priceRange, productGroups, productStatus } from '../product-list';
import { moveDown, moveUp } from '../reorder';
import type { ProductCatalogState } from '../useProductCatalog';

const props = defineProps<{ state: ProductCatalogState }>();
const { catalog, saving, error, notice, canManage, save } = props.state;

const open = ref(false);
/** null: o diálogo está criando. */
const editingId = ref<string | null>(null);

const groups = computed(() => (catalog.value ? productGroups(catalog.value) : []));
const noCategory = computed(() => catalog.value?.categories.length === 0);

function openDialog(product?: Product) {
  // Um aviso de uma ação anterior não é deste diálogo.
  error.value = null;
  notice.value = null;
  editingId.value = product?.id ?? null;
  open.value = true;
}

const move = (categoryId: string, ids: string[]) =>
  save(() => api.reorderProducts(categoryId, ids));
</script>

<template>
  <header class="products__head">
    <h2 class="products__head-title">Produtos</h2>
    <div v-if="canManage" class="products__head-action">
      <span v-if="noCategory" class="products__hint">Crie uma categoria antes.</span>
      <FfButton icon="add" label="Novo produto" :disable="noCategory" @click="openDialog()" />
    </div>
  </header>

  <EmptyState
    v-if="noCategory"
    icon="restaurant_menu"
    title="Nenhuma categoria cadastrada"
    text="Crie uma categoria, como Bebidas, para pôr os produtos."
  />
  <FfCard
    v-for="{ category, products } in groups"
    :key="category.id"
    flush
    :title="category.active ? category.name : `${category.name} (inativa)`"
    class="products__group"
  >
    <p v-if="products.length === 0" class="products__empty">Nenhum produto nesta categoria.</p>
    <FfListRow
      v-for="(product, index) in products"
      :key="product.id"
      :title="product.name"
      :subtitle="product.description || undefined"
      :photo-url="product.photoUrl"
      icon="restaurant"
      @click="openDialog(product)"
    >
      <template #meta>
        <span class="products__price">{{ priceRange(product) }}</span>
        <FfTag v-if="product.featured" tone="primary" label="Destaque" />
        <FfTag :tone="productStatus(product).tone" :label="productStatus(product).label" />
      </template>
      <template v-if="canManage" #actions>
        <FfButton
          variant="text"
          icon="arrow_upward"
          icon-only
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
        <FfButton
          variant="text"
          icon="arrow_downward"
          icon-only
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
      </template>
    </FfListRow>
  </FfCard>

  <ProductDialog v-model="open" v-model:product-id="editingId" :state="state" />
</template>

<style scoped>
.products__head {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 16px;
}

.products__head-title {
  margin: 0;
  font-size: 20px;
  font-weight: 700;
}

.products__head-action {
  display: flex;
  gap: 12px;
  align-items: center;
}

.products__hint {
  font-size: 13px;
  color: var(--ff-text-3);
}

.products__group + .products__group {
  margin-top: 20px;
}

.products__empty {
  margin: 0;
  padding: 0 28px;
  color: var(--ff-text-3);
}

.products__price {
  font-size: 15px;
  font-weight: 700;
}
</style>
