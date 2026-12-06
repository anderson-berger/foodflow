<script setup lang="ts">
// Página interna /_componentes: cada componente em cada estado, nos 3 temas (spec 003, 6.4).
import { symRoundedAdd } from '@quasar/extras/material-symbols-rounded';
import type { ThemeTokens } from '@foodflow/contracts';
import { deriveTheme } from '@foodflow/store-core';
import { computed, nextTick, onMounted, shallowRef, useTemplateRef, watch } from 'vue';
import { applyTheme } from '../modules/store/applyTheme';
import UiBadge from '../ui/UiBadge.vue';
import UiButton from '../ui/UiButton.vue';
import UiChip from '../ui/UiChip.vue';
import UiChoice from '../ui/UiChoice.vue';
import UiField from '../ui/UiField.vue';
import UiIconButton from '../ui/UiIconButton.vue';
import UiPrice from '../ui/UiPrice.vue';
import UiQuantity from '../ui/UiQuantity.vue';
import UiSegmented from '../ui/UiSegmented.vue';
import UiStatus from '../ui/UiStatus.vue';
import UiTextArea from '../ui/UiTextArea.vue';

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
</style>
