<script setup lang="ts">
import {
  symRoundedAdd,
  symRoundedCheck,
  symRoundedRemove,
} from '@quasar/extras/material-symbols-rounded';
// Os produtos da grade, por categoria, com o contador por produto (spec 013, seção 9).
import type { PublicMenu } from '@foodflow/contracts';
import type { SizedBuilder } from '@foodflow/store-core';
import { computed, shallowRef } from 'vue';
import UiBadge from '../../../ui/UiBadge.vue';
import UiIconButton from '../../../ui/UiIconButton.vue';
import UiPrice from '../../../ui/UiPrice.vue';
import PizzaDrawing from '../../pizza-builder/components/PizzaDrawing.vue';
import { partColor } from '../colors';

const props = defineProps<{ menu: PublicMenu; builder: SizedBuilder }>();

const RULES = {
  highest: (label: string) => `Mais de um ${label}: você paga o preço do ${label} mais caro.`,
  average: (label: string) => `Mais de um ${label}: você paga a média dos preços.`,
};

const grid = computed(() => props.builder.grid.value!);
const categories = computed(() =>
  props.menu.categories.filter(
    (category) => category.gridId === grid.value.id && category.products.length > 0,
  ),
);

/** A aba do primeiro produto escolhido; sem produto, a primeira categoria. */
function initialCategoryId(): string | undefined {
  const firstId = props.builder.parts.value[0];
  const own = categories.value.find((category) =>
    category.products.some((product) => product.id === firstId),
  );
  return (own ?? categories.value[0])?.id;
}

const chosenTab = shallowRef(initialCategoryId());
// Um cardápio recarregado pode tirar a categoria escolhida.
const tab = computed(() =>
  categories.value.some((category) => category.id === chosenTab.value)
    ? chosenTab.value
    : categories.value[0]?.id,
);

/** Setas esquerda e direita levam o foco para a outra categoria, se ela puder ser usada. */
const list = shallowRef<HTMLElement | null>(null);
function onKeydown(event: KeyboardEvent) {
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
  const tabs = [...(list.value?.querySelectorAll<HTMLButtonElement>('[role="tab"]') ?? [])];
  const index = tabs.indexOf(document.activeElement as HTMLButtonElement);
  if (index < 0) return;
  const next = tabs[event.key === 'ArrowRight' ? index + 1 : index - 1];
  if (next && !next.disabled) {
    event.preventDefault();
    next.focus();
  }
}

const rows = computed(() => {
  const sizeId = props.builder.sizeId.value;
  const category = categories.value.find((candidate) => candidate.id === tab.value);
  return (category?.products ?? []).map((product) => ({
    id: product.id,
    name: product.name,
    description: product.description,
    soldOut: product.soldOut,
    photoUrl: product.photoUrl,
    color: partColor(props.menu, grid.value.id, product.id),
    priceCents: product.prices.find((price) => price.sizeId === sizeId)?.priceCents ?? null,
    count: props.builder.countOf(product.id),
  }));
});
</script>

<template>
  <section aria-labelledby="parts-title">
    <h2 id="parts-title" class="title">Escolha os {{ grid.partLabelPlural }}</h2>
    <template v-if="builder.maxParts.value > 1">
      <p class="rule">{{ RULES[grid.pricingRule](grid.partLabel) }}</p>
      <p class="rule rule--count" aria-live="polite">
        {{ builder.parts.value.length }} de {{ builder.maxParts.value }} escolhidos
      </p>
    </template>

    <div
      v-if="categories.length > 1"
      ref="list"
      class="categories"
      role="tablist"
      aria-label="Categorias"
      @keydown="onKeydown"
    >
      <button
        v-for="category in categories"
        :key="category.id"
        type="button"
        role="tab"
        class="categories__tab"
        :aria-selected="tab === category.id"
        :disabled="
          builder.lockedCategoryId.value !== null && builder.lockedCategoryId.value !== category.id
        "
        @click="chosenTab = category.id"
      >
        {{ category.name }}
      </button>
    </div>
    <p v-if="categories.length > 1 && builder.lockedCategoryId.value" class="locked">
      Esta loja não mistura categorias no mesmo item.
    </p>

    <ul class="parts">
      <li v-for="row in rows" :key="row.id" class="part">
        <img
          v-if="row.photoUrl"
          class="part__photo"
          :src="row.photoUrl"
          alt=""
          width="48"
          height="48"
          loading="lazy"
        />
        <PizzaDrawing
          v-else
          class="part__drawing"
          :slices="[{ color: row.color }]"
          :label="row.name"
          aria-hidden="true"
        />
        <div class="part__text">
          <div class="part__heading">
            <h3 class="part__name">{{ row.name }}</h3>
            <UiBadge v-if="row.soldOut" kind="soldout">Esgotado hoje</UiBadge>
          </div>
          <p v-if="row.description" class="part__description">{{ row.description }}</p>
          <UiPrice v-if="row.priceCents !== null" :cents="row.priceCents" />
        </div>
        <div class="part__actions">
          <UiIconButton
            v-if="builder.maxParts.value === 1"
            :variant="row.count > 0 ? 'primary' : 'plain'"
            :icon="symRoundedCheck"
            :label="`Escolher ${row.name}`"
            :aria-pressed="row.count > 0"
            :disabled="row.soldOut"
            @click="builder.addPart(row.id)"
          />
          <template v-else>
            <template v-if="row.count > 0">
              <UiIconButton
                :icon="symRoundedRemove"
                :label="`Tirar ${row.name}`"
                @click="builder.removePart(builder.parts.value.lastIndexOf(row.id))"
              />
              <span class="part__count">{{ row.count }}</span>
            </template>
            <UiIconButton
              variant="primary"
              :icon="symRoundedAdd"
              :label="`Adicionar ${row.name}`"
              :disabled="builder.isFull.value || row.soldOut || !builder.canAddPart(row.id)"
              @click="builder.addPart(row.id)"
            />
          </template>
        </div>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.title {
  margin: 0 0 var(--ff-space-2);
  font-size: 20px;
  font-weight: 700;
  line-height: 28px;
}

.rule {
  margin: 0;
  color: var(--ff-ink-2);
  font-size: 14px;
  line-height: 20px;
}

.rule--count {
  font-weight: 700;
}

.categories {
  display: flex;
  box-sizing: border-box;
  gap: var(--ff-space-1);
  height: 48px;
  margin-top: var(--ff-space-3);
  padding: var(--ff-space-1);
  border-radius: var(--ff-radius-md);
  background: var(--ff-surface-sunken);
}

.categories__tab {
  flex: 1 1 0;
  min-width: 44px;
  padding: 0 var(--ff-space-3);
  border: 0;
  border-radius: calc(var(--ff-radius-md) - 4px);
  background: transparent;
  color: var(--ff-ink);
  font: inherit;
  cursor: pointer;
}

.categories__tab[aria-selected='true'] {
  background: var(--ff-surface);
  box-shadow: var(--ff-shadow-sm);
  font-weight: 700;
}

.categories__tab:disabled {
  color: var(--ff-ink-2);
  cursor: not-allowed;
}

.categories__tab:focus-visible {
  outline: 3px solid var(--ff-ink);
  outline-offset: 2px;
}

.locked {
  margin: var(--ff-space-2) 0 0;
  color: var(--ff-ink-2);
  font-size: 14px;
  line-height: 20px;
}

.parts {
  margin: var(--ff-space-3) 0 0;
  padding: 0;
  list-style: none;
}

.part {
  display: flex;
  align-items: center;
  gap: var(--ff-space-3);
  margin-bottom: var(--ff-space-2);
  padding: var(--ff-space-3);
  border: 1px solid var(--ff-line);
  border-radius: var(--ff-radius-md);
  background: var(--ff-surface);
}

.part__photo,
.part__drawing {
  flex: 0 0 auto;
  width: 48px;
  height: 48px;
  border-radius: 50%;
}

.part__photo {
  object-fit: cover;
}

.part__text {
  flex: 1;
  /* Sem isto, a descrição em uma linha alargaria a página. */
  min-width: 0;
  overflow-wrap: anywhere;
}

.part__heading {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--ff-space-2);
}

.part__name {
  margin: 0;
  font-size: 16px;
  font-weight: 700;
  line-height: 24px;
}

.part__description {
  overflow: hidden;
  margin: 0;
  color: var(--ff-ink-2);
  font-size: 14px;
  line-height: 20px;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.part__actions {
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  gap: var(--ff-space-2);
}

.part__count {
  min-width: 1ch;
  font-weight: 700;
  text-align: center;
}
</style>
