<script setup lang="ts">
// Página interna /_componentes: cada componente em cada estado, nos 3 temas (spec 003, 6.4).
import { symRoundedAdd, symRoundedShoppingBag } from '@quasar/extras/material-symbols-rounded';
import type { ThemeTokens } from '@foodflow/contracts';
import { deriveTheme } from '@foodflow/store-core';
import { computed, nextTick, onMounted, shallowRef, useTemplateRef, watch } from 'vue';
import { applyTheme } from '../modules/store/applyTheme';
import UiActionBar from '../ui/UiActionBar.vue';
import UiAlert from '../ui/UiAlert.vue';
import UiBadge from '../ui/UiBadge.vue';
import UiButton from '../ui/UiButton.vue';
import UiChip from '../ui/UiChip.vue';
import UiCartBar from '../ui/UiCartBar.vue';
import UiChoice from '../ui/UiChoice.vue';
import UiEmpty from '../ui/UiEmpty.vue';
import UiField from '../ui/UiField.vue';
import UiIconButton from '../ui/UiIconButton.vue';
import UiLayer from '../ui/UiLayer.vue';
import UiPrice from '../ui/UiPrice.vue';
import UiProductCard from '../ui/UiProductCard.vue';
import UiProductCardSkeleton from '../ui/UiProductCardSkeleton.vue';
import UiQuantity from '../ui/UiQuantity.vue';
import UiSegmented from '../ui/UiSegmented.vue';
import UiStatus from '../ui/UiStatus.vue';
import UiTextArea from '../ui/UiTextArea.vue';
import { useToast } from '../ui/toast';

const THEMES: { id: string; name: string; tokens: ThemeTokens }[] = [
  {
    id: 'esquina',
    name: 'Esquina 42',
    tokens: {
      primaryColor: 'manjericao',
      background: 'farinha',
      font: 'bricolage-grotesque',
      radius: 'arredondado',
    },
  },
  {
    id: 'brasa',
    name: 'Brasa Burger',
    tokens: { primaryColor: 'anil', background: 'neutro', font: 'dm-sans', radius: 'reto' },
  },
  {
    id: 'cantina',
    name: 'Cantina Lume',
    tokens: { primaryColor: 'vinho', background: 'creme', font: 'fraunces', radius: 'suave' },
  },
];

const WIDTHS = [
  { value: 'mobile', label: 'Celular' },
  { value: 'desktop', label: 'Desktop' },
];
const width = shallowRef('desktop');
const activeTheme = shallowRef('esquina');
const visible = computed(() =>
  width.value === 'mobile' ? THEMES.filter((t) => t.id === activeTheme.value) : THEMES,
);

const columns = useTemplateRef<HTMLElement[]>('columns');
function paint() {
  columns.value?.forEach((el) => {
    const theme = THEMES.find((t) => t.id === el.dataset.theme);
    if (theme) applyTheme(deriveTheme(theme.tokens), el);
  });
}
onMounted(paint);
// Ao trocar a largura, as colunas são recriadas: o tema vai de novo no elemento.
watch([width, activeTheme], () => void nextTick(paint));

// Foto de exemplo embutida: a loja não tem imagens locais.
const PHOTO = `data:image/svg+xml;utf8,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 90"><rect width="120" height="90" fill="burlywood"/><circle cx="60" cy="45" r="34" fill="tomato"/><circle cx="48" cy="38" r="7" fill="gold"/><circle cx="72" cy="52" r="7" fill="gold"/></svg>',
)}`;

const toast = useToast();
const barCents = shallowRef(7780);
const cartCount = shallowRef(0);
// Qual camada está aberta, como "tema:tipo". Só uma de cada vez, pois o diálogo sai da coluna.
const layer = shallowRef('');
function setLayer(value: boolean, key: string) {
  layer.value = value ? key : '';
}
function openLayer(themeId: string, kind: string) {
  const theme = THEMES.find((t) => t.id === themeId);
  // A camada fica fora da coluna: leva o tema da coluna para a página toda.
  if (theme) applyTheme(deriveTheme(theme.tokens));
  layer.value = `${themeId}:${kind}`;
}

const quantity = shallowRef(2);
const quantityMin = shallowRef(1);
const quantityMax = shallowRef(50);
const name = shallowRef('Marina');
const phone = shallowRef('');
const email = shallowRef('marina@');
const note = shallowRef('Sem cebola, por favor');
const mode = shallowRef('delivery');
const radio = shallowRef('media');
const MODES = [
  { value: 'delivery', label: 'Entrega' },
  { value: 'pickup', label: 'Retirada' },
];
</script>

<template>
  <main class="page">
    <header class="page__top">
      <h1 class="page__title">Componentes</h1>
      <UiSegmented v-model="width" :options="WIDTHS" label="Largura" />
      <div v-if="width === 'mobile'" class="page__tabs">
        <UiChip
          v-for="t in THEMES"
          :key="t.id"
          mode="nav"
          :active="activeTheme === t.id"
          @click="activeTheme = t.id"
          >{{ t.name }}</UiChip
        >
      </div>
    </header>

    <div class="page__columns" :class="{ 'page__columns--mobile': width === 'mobile' }">
      <section
        v-for="t in visible"
        :key="t.id"
        ref="columns"
        class="col"
        :data-theme="t.id"
        :aria-label="t.name"
      >
        <h2 class="col__title">{{ t.name }}</h2>

        <h3 class="block">Botão</h3>
        <div class="row">
          <div class="item"><UiButton>Adicionar</UiButton><small>Primário</small></div>
          <div class="item">
            <UiButton variant="secondary">Ver cardápio</UiButton><small>Secundário</small>
          </div>
          <div class="item">
            <UiButton variant="tertiary">Esqueci a senha</UiButton><small>Terciário</small>
          </div>
          <div class="item">
            <UiButton variant="destructive">Remover</UiButton><small>Destrutivo</small>
          </div>
          <div class="item">
            <UiButton loading>Finalizar</UiButton><small>Primário · loading</small>
          </div>
          <div class="item">
            <UiButton disabled>Escolha 1 sabor</UiButton><small>Primário · disabled</small>
          </div>
          <div class="item">
            <UiButton block>Largura total</UiButton><small>Primário · block</small>
          </div>
        </div>

        <h3 class="block">Botão de ícone</h3>
        <div class="row">
          <div class="item">
            <UiIconButton :icon="symRoundedAdd" label="Adicionar" /><small>Plano</small>
          </div>
          <div class="item">
            <UiIconButton :icon="symRoundedAdd" label="Adicionar" variant="primary" /><small
              >Primário</small
            >
          </div>
          <div class="item">
            <UiIconButton :icon="symRoundedAdd" label="Adicionar" disabled /><small>Disabled</small>
          </div>
        </div>

        <h3 class="block">Quantidade</h3>
        <div class="row">
          <div class="item">
            <UiQuantity v-model="quantity" label="Quantidade de Calabresa" /><small>Padrão</small>
          </div>
          <div class="item">
            <UiQuantity v-model="quantityMin" label="Quantidade de Mussarela" /><small
              >No mínimo</small
            >
          </div>
          <div class="item">
            <UiQuantity v-model="quantityMax" :max="50" label="Quantidade de Água" /><small
              >Mude o valor até 50</small
            >
          </div>
        </div>

        <h3 class="block">Campo</h3>
        <div class="stack">
          <div class="item">
            <UiField v-model="name" label="Nome" autocomplete="name" /><small>Padrão</small>
          </div>
          <div class="item">
            <UiField
              v-model="phone"
              label="Telefone"
              type="tel"
              placeholder="(11) 99999-0000"
              hint="Com DDD"
            /><small>Dica</small>
          </div>
          <div class="item">
            <UiField v-model="email" label="E-mail" type="email" error="E-mail incompleto" /><small
              >Erro</small
            >
          </div>
          <div class="item">
            <UiField v-model="name" label="Bairro" disabled /><small>Disabled</small>
          </div>
        </div>

        <h3 class="block">Área de texto</h3>
        <div class="stack">
          <div class="item">
            <UiTextArea v-model="note" label="Observação" :maxlength="140" /><small
              >Com contador</small
            >
          </div>
          <div class="item">
            <UiTextArea
              v-model="phone"
              label="Observação"
              :maxlength="140"
              error="Escreva menos"
            /><small>Erro</small>
          </div>
        </div>

        <h3 class="block">Escolha em cartão</h3>
        <div class="stack">
          <div class="item">
            <UiChoice
              type="radio"
              :name="`size-${t.id}`"
              label="Média"
              description="6 fatias"
              price="R$ 42,00"
              :checked="radio === 'media'"
              @change="radio = 'media'"
            /><small>Rádio · marcado</small>
          </div>
          <div class="item">
            <UiChoice
              type="radio"
              :name="`size-${t.id}`"
              label="Grande"
              price="R$ 52,00"
              :checked="radio === 'grande'"
              @change="radio = 'grande'"
            /><small>Rádio · padrão</small>
          </div>
          <div class="item">
            <UiChoice type="checkbox" label="Borda de catupiry" price="+ R$ 12,00" /><small
              >Caixa · padrão</small
            >
          </div>
          <div class="item">
            <UiChoice type="checkbox" label="Azeitona" sold-out /><small>Esgotado</small>
          </div>
          <div class="item">
            <UiChoice type="checkbox" label="Bacon" price="+ R$ 6,00" limit-reached /><small
              >Limite atingido</small
            >
          </div>
        </div>

        <h3 class="block">Chip</h3>
        <div class="row">
          <div class="item"><UiChip>Pizzas</UiChip><small>Toggle · inativo</small></div>
          <div class="item">
            <UiChip active :count="3">Bebidas</UiChip><small>Toggle · ativo</small>
          </div>
          <div class="item"><UiChip mode="nav" active>Doces</UiChip><small>Nav · ativo</small></div>
          <div class="item"><UiChip mode="nav">Combos</UiChip><small>Nav · inativo</small></div>
        </div>

        <h3 class="block">Segmentado</h3>
        <div class="item">
          <UiSegmented v-model="mode" :options="MODES" label="Como receber" /><small
            >Entrega / Retirada</small
          >
        </div>

        <h3 class="block">Selo</h3>
        <div class="row">
          <div class="item"><UiBadge kind="popular">Mais pedido</UiBadge></div>
          <div class="item"><UiBadge kind="discount">-15%</UiBadge></div>
          <div class="item"><UiBadge kind="veg">Vegetariana</UiBadge></div>
          <div class="item"><UiBadge kind="new">Novo</UiBadge></div>
          <div class="item"><UiBadge kind="soldout">Esgotado hoje</UiBadge></div>
        </div>

        <h3 class="block">Status</h3>
        <div class="row">
          <div class="item"><UiStatus open>Aberto até 23h30</UiStatus></div>
          <div class="item"><UiStatus :open="false">Fechado · abre às 18h</UiStatus></div>
        </div>

        <h3 class="block">Preço</h3>
        <div class="row">
          <div class="item"><UiPrice :cents="3990" /><small>md</small></div>
          <div class="item"><UiPrice :cents="3990" size="lg" /><small>lg</small></div>
          <div class="item"><UiPrice :cents="3990" from /><small>A partir de</small></div>
          <div class="item">
            <div class="on-surface"><UiPrice :cents="3640" :old-cents="4290" /></div>
            <small>Promoção · sobre a superfície</small>
          </div>
        </div>

        <h3 class="block">Card de produto</h3>
        <div class="stack">
          <div class="item">
            <UiProductCard
              name="Calabresa"
              description="Molho de tomate, mussarela, calabresa fatiada e cebola roxa."
              :price-cents="3990"
              from
              :photo-url="PHOTO"
              :badge="{ kind: 'popular', text: 'Mais pedido' }"
            /><small>Linha · com foto e selo</small>
          </div>
          <div class="item">
            <UiProductCard
              name="Quatro queijos"
              :price-cents="4290"
              description="Mussarela, provolone, parmesão e gorgonzola."
              ><template #media><span class="media-note">Desenho</span></template></UiProductCard
            ><small>Linha · slot media</small>
          </div>
          <div class="item">
            <UiProductCard name="Guaraná 2 L" :price-cents="1200" photo-tone="drink" /><small
              >Linha · sem foto, inicial</small
            >
          </div>
          <div class="item">
            <UiProductCard
              name="Portuguesa"
              description="Presunto, ovo, cebola e azeitona."
              :price-cents="4190"
              :photo-url="PHOTO"
              unavailable="Esgotado hoje"
            /><small>Linha · indisponível</small>
          </div>
          <div class="item"><UiProductCardSkeleton /><small>Linha · skeleton</small></div>
          <div class="cards">
            <div class="item">
              <UiProductCard
                layout="column"
                name="Brigadeiro"
                description="Pizza doce de chocolate."
                :price-cents="3600"
                photo-tone="sweet"
                :photo-url="PHOTO"
                :badge="{ kind: 'new', text: 'Novo' }"
              /><small>Coluna · com foto</small>
            </div>
            <div class="item">
              <UiProductCard layout="column" name="Margherita" :price-cents="3800" /><small
                >Coluna · sem foto</small
              >
            </div>
            <div class="item">
              <UiProductCard
                layout="column"
                name="Calzone"
                :price-cents="3200"
                unavailable="Esgotado hoje"
              /><small>Coluna · indisponível</small>
            </div>
            <div class="item">
              <UiProductCardSkeleton layout="column" /><small>Coluna · skeleton</small>
            </div>
          </div>
        </div>

        <h3 class="block">Barra de ação</h3>
        <div class="stack">
          <div class="item">
            <UiActionBar label="Adicionar" :cents="3990" /><small>Padrão</small>
          </div>
          <div class="item">
            <UiActionBar label="Adicionar" :count="2" :cents="barCents" /><small
              >Com contagem</small
            >
          </div>
          <div class="item">
            <UiButton variant="secondary" @click="barCents += 500">Somar R$ 5,00 ao preço</UiButton
            ><small>Muda o preço da barra acima</small>
          </div>
          <div class="item">
            <UiActionBar
              label="Adicionar"
              :cents="3990"
              disabled
              disabled-reason="Escolha 1 sabor"
            /><small>Desabilitada</small>
          </div>
          <div class="item">
            <UiActionBar label="Adicionar" :cents="3990" loading /><small>Loading</small>
          </div>
        </div>

        <h3 class="block">Toast</h3>
        <div class="item">
          <UiButton
            variant="secondary"
            @click="
              toast.show({
                message: 'Calabresa removida',
                actionLabel: 'Desfazer',
                onAction: () => toast.show({ message: 'Calabresa de volta' }),
              })
            "
            >Mostrar toast com Desfazer</UiButton
          ><small>Some em 5 s</small>
        </div>

        <h3 class="block">Alerta</h3>
        <div class="stack">
          <div class="item">
            <UiAlert kind="error">Não foi possível enviar o pedido. Tente de novo.</UiAlert
            ><small>Erro</small>
          </div>
          <div class="item">
            <UiAlert kind="info">Entrega em até 50 minutos.</UiAlert><small>Informação</small>
          </div>
        </div>

        <h3 class="block">Barra do carrinho</h3>
        <div class="stack">
          <div class="item">
            <UiCartBar :count="cartCount" :total-cents="cartCount * 3990" /><small
              >Com 0 itens não aparece</small
            >
          </div>
          <div class="item">
            <UiButton variant="secondary" @click="cartCount += 1">+1</UiButton
            ><small>Sobe 8 px a cada item</small>
          </div>
        </div>

        <h3 class="block">Vazio</h3>
        <UiEmpty
          :icon="symRoundedShoppingBag"
          title="Seu carrinho está vazio"
          text="Escolha uma pizza para começar."
        >
          <template #action><UiButton variant="secondary">Ver cardápio</UiButton></template>
        </UiEmpty>

        <h3 class="block">Camada</h3>
        <div class="row">
          <UiButton variant="secondary" @click="openLayer(t.id, 'modal')">Abrir modal</UiButton>
          <UiButton variant="secondary" @click="openLayer(t.id, 'drawer')">Abrir drawer</UiButton>
          <UiButton variant="secondary" @click="openLayer(t.id, 'footer')"
            >Abrir com rodapé</UiButton
          >
        </div>
        <UiLayer
          :model-value="layer === `${t.id}:modal`"
          title="Calabresa"
          @update:model-value="setLayer($event, `${t.id}:modal`)"
          >Molho de tomate, mussarela, calabresa fatiada e cebola roxa.</UiLayer
        >
        <UiLayer
          :model-value="layer === `${t.id}:drawer`"
          variant="drawer"
          title="Seu carrinho"
          @update:model-value="setLayer($event, `${t.id}:drawer`)"
          >Dois itens no carrinho.</UiLayer
        >
        <UiLayer
          :model-value="layer === `${t.id}:footer`"
          title="Monte sua pizza"
          @update:model-value="setLayer($event, `${t.id}:footer`)"
        >
          <p v-for="n in 12" :key="n">Linha de exemplo {{ n }} para rolar o corpo da camada.</p>
          <template #footer
            ><UiActionBar label="Adicionar" :count="2" :cents="barCents"
          /></template>
        </UiLayer>
      </section>
    </div>
  </main>
</template>

<style scoped>
.page {
  padding: var(--ff-space-4);
  font-family: system-ui, sans-serif;
}
.page__top {
  display: grid;
  gap: var(--ff-space-3);
  max-width: 320px;
  margin-bottom: var(--ff-space-4);
}
.page__title {
  margin: 0;
}
.page__tabs {
  display: flex;
  flex-wrap: wrap;
  gap: var(--ff-space-2);
}
.page__columns {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: var(--ff-space-4);
  align-items: start;
}
.page__columns--mobile {
  grid-template-columns: 360px;
}
.col {
  padding: var(--ff-space-4);
  background: var(--ff-background);
  color: var(--ff-ink);
  font-family: var(--ff-font-body);
  border-radius: var(--ff-radius-lg);
}
.col__title {
  margin: 0 0 var(--ff-space-3);
  font-family: var(--ff-font-display);
  font-size: 24px;
}
.block {
  margin: var(--ff-space-5) 0 var(--ff-space-2);
  font-size: 14px;
  text-transform: uppercase;
  color: var(--ff-ink-2);
}
.row {
  display: flex;
  flex-wrap: wrap;
  gap: var(--ff-space-4);
}
.stack {
  display: grid;
  gap: var(--ff-space-3);
}
.item {
  display: grid;
  gap: var(--ff-space-1);
  justify-items: start;
}
.stack .item {
  justify-items: stretch;
}
.item small {
  font-size: 12px;
  color: var(--ff-ink-2);
}
.on-surface {
  padding: var(--ff-space-2) var(--ff-space-3);
  background: var(--ff-surface);
  border-radius: var(--ff-radius-md);
}
.cards {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
  gap: var(--ff-space-3);
}
.media-note {
  font-size: 12px;
  color: var(--ff-ink-2);
}
</style>
