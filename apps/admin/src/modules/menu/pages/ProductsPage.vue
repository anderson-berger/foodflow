<script setup lang="ts">
// A lista do cardápio inteiro (spec 013, seção 8): um cartão por categoria.
// Moldes: modules/product-catalog/tabs/ProductsTab.vue e modules/pizza-catalog/tabs/FlavorsTab.vue
// (miniatura, nome, toggle e lápis), sem importar.
import { ApiError } from '@foodflow/api-client';
import type { MenuProduct } from '@foodflow/contracts';
import { useQuasar } from 'quasar';
import { computed, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter, type LocationQueryRaw } from 'vue-router';
import { api } from '../../../boot/api';
import EmptyState from '../../../components/EmptyState.vue';
import PageHeader from '../../../components/PageHeader.vue';
import PageShell from '../../../components/PageShell.vue';
import FfCard from '../../../components/ui/FfCard.vue';
import FfNotice from '../../../components/ui/FfNotice.vue';
import FfTable, { type FfTableColumn } from '../../../components/ui/FfTable.vue';
import FfTag from '../../../components/ui/FfTag.vue';
import { useSessionStore } from '../../../stores/session';
import { productCanSoldOut, soldOutLabel, soldOutText, soldOutVariants } from '../availability';
import NewProductDialog from '../components/NewProductDialog.vue';
import { clearDraft, draftKey, readDraft, type ProductDraft } from '../product-draft';
import { isMenuEmpty, productPriceText, productSections, rangeText } from '../product-list';
import { useMenuConfig } from '../useMenuConfig';

const state = useMenuConfig();
const { menu, loading, saving, error, notice, canManage, canToggle, load, save, toggleSoldOut } =
  state;
const router = useRouter();
const route = useRoute();
const session = useSessionStore();
const $q = useQuasar();
const mobile = computed(() => $q.screen.lt.sm);

const query = ref('');
const sections = computed(() => (menu.value ? productSections(menu.value, query.value) : []));
const empty = computed(() => (menu.value ? isMenuEmpty(menu.value) : false));
const hasProducts = computed(() => (menu.value?.products.length ?? 0) > 0);

const columns = computed<FfTableColumn[]>(() => [
  { key: 'name', label: 'Produto' },
  { key: 'price', label: 'Preço' },
  { key: 'featured', label: 'Destaque' },
  { key: 'soldout', label: 'Esgotado' },
  { key: 'active', label: 'Ativo' },
  { key: 'actions', label: 'Ações', srOnly: true },
]);

const editPath = (product: MenuProduct) => `/cardapio/produtos/${product.id}`;
const openProduct = (product: MenuProduct) => void router.push(editPath(product));

// Criar produto é um modal sobre a lista, guardado na URL (spec 017, decisão 192).
const newTo = (categoryId?: string) => ({
  query: { novo: '1', ...(categoryId ? { categoria: categoryId } : {}) } as LocationQueryRaw,
});
const newOpen = computed(() => route.query.novo === '1' && canManage.value && menu.value !== null);
const newCategory = computed(() =>
  typeof route.query.categoria === 'string' ? route.query.categoria : undefined,
);

/** Fecha o modal: se a entrada anterior é a lista, o "voltar" dela; senão tira a query. */
function closeNew() {
  const back = (window.history.state as { back?: string | null } | null)?.back;
  if (back === '/cardapio/produtos') void router.back();
  else void router.replace({ query: {} });
}

// Sem catalog.manage não há o que criar: o ?novo=1 sai da URL.
watch(
  () => [route.query.novo, canManage.value] as const,
  ([novo, manage]) => {
    if (novo === '1' && !manage) void router.replace({ query: {} });
  },
  { immediate: true },
);

/** O rascunho guardado: o clique em "Novo produto" pergunta antes de abrir. */
const draft = ref<ProductDraft | null>(null);
const currentKey = () => draftKey(session.me?.activeTenant?.id, session.me?.account.id);
const refreshDraft = () => {
  draft.value = readDraft(currentKey());
};

const askOpen = ref(false);
const askCategory = ref<string | undefined>(undefined);
const draftName = computed(() => draft.value?.values.name.trim() ?? '');

/** Sem rascunho abre direto; com rascunho pergunta (só no clique, não ao recarregar). */
function startNew(categoryId?: string) {
  refreshDraft();
  if (!draft.value) {
    void router.push(newTo(categoryId));
    return;
  }
  askCategory.value = categoryId;
  askOpen.value = true;
}
function continueDraft() {
  askOpen.value = false;
  void router.push(newTo());
}
function startOther() {
  askOpen.value = false;
  clearDraft(currentKey());
  refreshDraft();
  void router.push(newTo(askCategory.value));
}

const setActive = (product: MenuProduct, active: boolean) =>
  save(() => api.updateMenuProduct(product.id, { version: product.version, active }));
const setFeatured = (product: MenuProduct) =>
  save(() =>
    api.updateMenuProduct(product.id, { version: product.version, featured: !product.featured }),
  );

/** O modelo só entra num cardápio vazio; se outra pessoa já montou, só recarrega. */
async function applyStarter() {
  const applied = ref(false);
  await save(async () => {
    try {
      await api.applyMenuPizzeriaStarter();
      applied.value = true;
    } catch (err) {
      if (!(err instanceof ApiError && err.code === 'menu_not_empty')) throw err;
    }
  });
  if (applied.value && !error.value) {
    notice.value =
      'Modelo aplicado. Ponha os preços em Configuração › Faixas ou nos próprios produtos.';
  }
}

/** Quem acabou de criar um produto vê o aviso (spec 015, 017). */
const created = ref<string | null>(null);
function onCreated() {
  created.value = 'Produto criado.';
  refreshDraft();
  closeNew();
}

onMounted(() => {
  refreshDraft();
  void load();
});
</script>

<template>
  <PageShell>
    <PageHeader title="Produtos">
      <template #actions>
        <q-input
          v-if="menu && hasProducts"
          v-model="query"
          class="products-search"
          outlined
          dense
          clearable
          placeholder="Buscar pelo nome"
          aria-label="Buscar produto pelo nome"
          hide-bottom-space
        >
          <template #prepend><q-icon name="search" /></template>
        </q-input>
        <q-btn
          class="ff-btn ff-tap"
          v-if="canManage && menu && !empty"
          icon="add"
          @click="startNew()"
          color="primary"
          unelevated
          no-caps
          :label="$q.screen.lt.sm ? undefined : 'Novo produto'"
          :round="$q.screen.lt.sm"
          aria-label="Novo produto"
        />
      </template>
    </PageHeader>

    <FfNotice v-if="created" tone="info">{{ created }}</FfNotice>
    <FfNotice v-if="notice" tone="attention">
      {{ notice }}
      <template #action>
        <q-btn
          class="ff-btn"
          label="Abrir Configuração"
          @click="router.push('/cardapio/configuracao')"
          flat
          no-caps
        />
      </template>
    </FfNotice>
    <FfNotice v-if="error" tone="error">
      {{ error }}
      <template #action
        ><q-btn class="ff-btn" label="Recarregar" @click="load" flat no-caps
      /></template>
    </FfNotice>
    <q-spinner v-if="loading && !menu" size="2em" aria-label="Carregando" />

    <template v-if="menu">
      <EmptyState
        v-if="empty"
        icon="restaurant_menu"
        title="Seu cardápio está vazio"
        text="Comece com o modelo de pizzaria (categorias, tamanhos e ingredientes comuns) ou crie o primeiro produto."
      >
        <div v-if="canManage" class="products-empty__actions">
          <q-btn
            class="ff-btn"
            icon="local_pizza"
            label="Começar com o modelo de pizzaria"
            :loading="saving"
            @click="applyStarter"
            color="primary"
            unelevated
            no-caps
          />
          <q-btn
            class="ff-btn"
            icon="add"
            label="Novo produto"
            @click="startNew()"
            outline
            no-caps
          />
        </div>
      </EmptyState>

      <EmptyState
        v-else-if="sections.length === 0"
        icon="search_off"
        title="Nenhum produto encontrado"
        text="Tente outro nome."
      />

      <FfCard
        v-for="{ category, products } in sections"
        :key="category.id"
        flush
        :title="category.name"
        class="products-card"
      >
        <template v-if="!category.active" #actions>
          <FfTag tone="neutral" label="Inativa" />
        </template>
        <div v-if="products.length === 0" class="products-card__empty">
          <span>Nenhum produto</span>
          <a
            v-if="canManage"
            :href="router.resolve(newTo(category.id)).href"
            @click.prevent="startNew(category.id)"
            >Novo produto</a
          >
        </div>
        <ul v-else-if="mobile" class="prow-list" :aria-label="`Produtos de ${category.name}`">
          <template v-for="product in products" :key="product.id">
            <li class="prow" @click="openProduct(product)">
              <img v-if="product.photoUrl" :src="product.photoUrl" alt="" class="prow__photo" />
              <span v-else class="prow__photo prow__photo--empty" aria-hidden="true">
                {{ product.name.charAt(0).toUpperCase() }}
              </span>
              <div class="prow__text">
                <div class="prow__name" :class="{ 'prow__name--off': !product.active }">
                  {{ product.name }}
                </div>
                <div class="prow__detail">
                  <span class="prow__price">{{ productPriceText(product, category, menu) }}</span>
                  <q-icon
                    v-if="product.featured"
                    name="star"
                    size="14px"
                    class="prow__star"
                    role="img"
                    aria-label="Em destaque"
                  />
                </div>
                <FfTag
                  v-if="soldOutText(product.availability)"
                  tone="attention"
                  :label="soldOutText(product.availability)!"
                  class="prow__tag"
                />
              </div>
              <span class="prow__ctl" @click.stop @keydown.stop>
                <q-toggle
                  :model-value="product.active"
                  color="primary"
                  :aria-label="`${product.name}: ativo`"
                  :disable="saving || !canManage"
                  @update:model-value="(active: boolean) => setActive(product, active)"
                />
              </span>
              <span class="prow__ctl" @click.stop @keydown.stop>
                <q-btn
                  icon="more_horiz"
                  class="ff-btn prow__more"
                  :aria-label="`Mais ações de ${product.name}`"
                  flat
                  no-caps
                  round
                >
                  <q-menu auto-close>
                    <q-list class="prow__menu">
                      <q-item clickable :to="editPath(product)">
                        <q-item-section>Editar</q-item-section>
                      </q-item>
                      <q-item
                        clickable
                        :disable="saving || !canManage"
                        @click="setFeatured(product)"
                      >
                        <q-item-section>
                          {{ product.featured ? 'Tirar o destaque' : 'Destacar' }}
                        </q-item-section>
                      </q-item>
                      <q-item
                        v-if="productCanSoldOut(product, category)"
                        clickable
                        :disable="saving || !canToggle"
                        @click="
                          toggleSoldOut('menu_product', product.id, !product.availability.soldOut)
                        "
                      >
                        <q-item-section>
                          {{
                            product.availability.soldOut ? 'Desfazer esgotado' : 'Marcar esgotado'
                          }}
                        </q-item-section>
                      </q-item>
                    </q-list>
                  </q-menu>
                </q-btn>
              </span>
            </li>
            <template v-if="productCanSoldOut(product, category)">
              <li
                v-for="variation in soldOutVariants(product)"
                :key="variation.id"
                class="prow prow--variant"
              >
                <div class="prow__text">
                  <div class="prow__name">{{ variation.name }}</div>
                  <div class="prow__detail">
                    <span class="prow__price">{{ rangeText([variation.priceCents]) }}</span>
                  </div>
                  <FfTag
                    v-if="soldOutText(variation.availability)"
                    tone="attention"
                    :label="soldOutText(variation.availability)!"
                    class="prow__tag"
                  />
                </div>
                <span class="prow__ctl prow__ctl--sold">
                  <q-toggle
                    :model-value="variation.availability.soldOut"
                    color="primary"
                    label="Esgotado"
                    :aria-label="soldOutLabel(variation.name, product.name)"
                    :disable="saving || !canToggle"
                    @update:model-value="
                      (soldOut: boolean) => toggleSoldOut('menu_variant', variation.id, soldOut)
                    "
                  />
                </span>
              </li>
            </template>
          </template>
        </ul>
        <FfTable
          v-else
          class="products-table"
          :columns="columns"
          :label="`Produtos de ${category.name}`"
        >
          <template v-for="product in products" :key="product.id">
            <tr class="ff-table__click" @click="openProduct(product)">
              <td data-label="Produto">
                <div class="products-name">
                  <img
                    v-if="product.photoUrl"
                    :src="product.photoUrl"
                    alt=""
                    class="products-thumb"
                  />
                  <span v-else class="products-thumb products-thumb--empty">
                    <q-icon name="restaurant_menu" size="20px" aria-hidden="true" />
                    <span class="products-sr">Sem foto</span>
                  </span>
                  <span class="products-title">{{ product.name }}</span>
                </div>
                <FfTag
                  v-if="soldOutText(product.availability)"
                  tone="attention"
                  :label="soldOutText(product.availability)!"
                  class="products-tag"
                />
              </td>
              <td data-label="Preço">{{ productPriceText(product, category, menu) }}</td>
              <td class="ff-table__ctl products-star" @click.stop @keydown.stop>
                <q-btn
                  class="ff-btn"
                  :class="{ 'products-star--on': product.featured }"
                  :icon="product.featured ? 'star' : 'star_border'"
                  :aria-label="
                    product.featured
                      ? `Tirar o destaque de ${product.name}`
                      : `Destacar ${product.name}`
                  "
                  :disable="saving || !canManage"
                  @click="setFeatured(product)"
                  flat
                  no-caps
                  round
                />
              </td>
              <td class="ff-table__ctl" @click.stop @keydown.stop>
                <q-toggle
                  v-if="productCanSoldOut(product, category)"
                  :model-value="product.availability.soldOut"
                  color="primary"
                  :aria-label="soldOutLabel(product.name)"
                  :disable="saving || !canToggle"
                  @update:model-value="
                    (soldOut: boolean) => toggleSoldOut('menu_product', product.id, soldOut)
                  "
                />
              </td>
              <td class="ff-table__ctl" @click.stop @keydown.stop>
                <q-toggle
                  :model-value="product.active"
                  color="primary"
                  :aria-label="`${product.name}: ativo`"
                  :disable="saving || !canManage"
                  @update:model-value="(active: boolean) => setActive(product, active)"
                />
              </td>
              <td class="ff-table__actions" @click.stop @keydown.stop>
                <q-btn
                  class="ff-btn"
                  icon="edit"
                  :aria-label="`Editar ${product.name}`"
                  @click="openProduct(product)"
                  flat
                  no-caps
                  round
                />
              </td>
            </tr>
            <template v-if="productCanSoldOut(product, category)">
              <tr v-for="variation in soldOutVariants(product)" :key="variation.id">
                <td data-label="Produto">
                  <div class="products-variant">
                    <span class="products-title products-title--variant">{{ variation.name }}</span>
                    <FfTag
                      v-if="soldOutText(variation.availability)"
                      tone="attention"
                      :label="soldOutText(variation.availability)!"
                      class="products-tag"
                    />
                  </div>
                </td>
                <td data-label="Preço">{{ rangeText([variation.priceCents]) }}</td>
                <td class="ff-table__ctl" />
                <td class="ff-table__ctl">
                  <q-toggle
                    :model-value="variation.availability.soldOut"
                    color="primary"
                    :aria-label="soldOutLabel(variation.name, product.name)"
                    :disable="saving || !canToggle"
                    @update:model-value="
                      (soldOut: boolean) => toggleSoldOut('menu_variant', variation.id, soldOut)
                    "
                  />
                </td>
                <td class="ff-table__ctl" />
                <td class="ff-table__actions" />
              </tr>
            </template>
          </template>
        </FfTable>
      </FfCard>
    </template>

    <q-dialog v-model="askOpen">
      <q-card class="products-ask">
        <q-card-section>
          <h2 class="products-ask__title">
            {{
              draftName
                ? `Você tem um produto começado: ${draftName}.`
                : 'Você tem um produto começado.'
            }}
          </h2>
        </q-card-section>
        <q-card-actions align="right" class="products-ask__actions">
          <q-btn class="ff-btn" label="Começar outro" @click="startOther" outline no-caps />
          <q-btn
            class="ff-btn"
            label="Continuar"
            @click="continueDraft"
            color="primary"
            unelevated
            no-caps
          />
        </q-card-actions>
      </q-card>
    </q-dialog>

    <NewProductDialog
      v-if="menu && canManage"
      :model-value="newOpen"
      :state="state"
      :category-id="newCategory"
      @update:model-value="(open) => !open && closeNew()"
      @created="onCreated"
      @closed="refreshDraft"
    />
  </PageShell>
</template>

<style scoped>
/* Estrela de destaque: âmbar, também no hover. */
.q-btn.products-star--on.q-btn--round,
.q-btn.products-star--on.q-btn--round:hover {
  color: var(--ff-star);
}

/* Celular: uma linha por produto, com a foto, o nome, o detalhe, a chave e o "⋯". */
.prow-list {
  margin: 0;
  padding: 0;
  list-style: none;
}

.prow {
  display: flex;
  gap: 12px;
  align-items: center;
  min-height: 64px;
  padding: 8px 8px 8px 16px;
  border-top: 1px solid var(--ff-divider);
  cursor: pointer;
}

.prow:first-child {
  border-top: 0;
}

.prow__photo {
  display: inline-flex;
  flex: 0 0 40px;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  object-fit: cover;
  border-radius: 10px;
}

.prow__photo--empty {
  color: var(--ff-text-3);
  font-weight: 700;
  background: var(--ff-neutral-soft);
}

.prow__text {
  flex: 1 1 0;
  min-width: 0;
}

.prow__name {
  overflow: hidden;
  font-size: 15px;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.prow__name--off {
  color: var(--ff-text-3);
}

.prow__detail {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
  color: var(--ff-text-3);
  font-size: 13px;
}

.prow__price {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.prow__star {
  flex: none;
  color: var(--ff-star);
}

.prow--variant {
  min-height: 52px;
  padding-left: 68px;
  cursor: default;
  background: var(--ff-bg);
}

.prow__tag {
  margin-top: 4px;
}

.prow__ctl--sold {
  padding-right: 8px;
}

.prow__ctl {
  display: inline-flex;
  flex: none;
  align-items: center;
}

.prow__more {
  width: 44px;
  height: 44px;
}

.prow__menu .q-item {
  min-height: 44px;
}

.products-ask {
  width: min(440px, 92vw);
}

.products-ask__title {
  margin: 0;
  font-size: 18px;
  font-weight: 700;
  line-height: 1.3;
  overflow-wrap: anywhere;
}

.products-ask__actions {
  flex-wrap: wrap;
  gap: 8px;
  padding: 8px 16px 16px;
}

.products-search {
  min-width: 240px;
}

.products-empty__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  justify-content: center;
}

.products-card__empty {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 16px;
  align-items: center;
  justify-content: space-between;
  padding: 0 24px 24px;
  color: var(--ff-text-3);
}

.products-name {
  display: flex;
  gap: 12px;
  align-items: center;
}

.products-tag {
  margin-top: 4px;
  margin-left: 52px;
}

/* A variação fica recuada sob o produto, na altura do nome (40 px de foto + 12 de espaço). */
.products-variant {
  padding-left: 52px;
}

.products-variant .products-tag {
  display: block;
  width: fit-content;
  margin-left: 0;
}

.products-title--variant {
  font-weight: 600;
}

.products-thumb {
  display: inline-flex;
  flex: 0 0 40px;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  object-fit: cover;
  border-radius: 10px;
}

.products-thumb--empty {
  color: var(--ff-text-3);
  background: var(--ff-neutral-soft);
}

.products-card__empty a {
  color: var(--ff-text-secondary);
  font-weight: 600;
  text-decoration: none;
}

.products-card__empty a:hover {
  text-decoration: underline;
}

.products-title {
  font-weight: 700;
}

.products-sr {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
  white-space: nowrap;
}
</style>
