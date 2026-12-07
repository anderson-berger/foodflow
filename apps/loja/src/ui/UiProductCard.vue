<script setup lang="ts">
// Card de produto do Balcão, linha ou coluna (spec 003, 6.4).
import { symRoundedAdd } from '@quasar/extras/material-symbols-rounded';
import { QIcon } from 'quasar';
import { computed, useId } from 'vue';
import { RouterLink, type RouteLocationRaw } from 'vue-router';
import UiBadge from './UiBadge.vue';
import UiPrice from './UiPrice.vue';

const props = withDefaults(
  defineProps<{
    name: string;
    description?: string | undefined;
    /** Sem preço (sabor sem faixa para os tamanhos ativos), o card não mostra valor. */
    priceCents?: number | undefined;
    from?: boolean;
    photoUrl?: string | undefined;
    photoTone?: 'pizza' | 'drink' | 'sweet' | undefined;
    badge?: { kind: 'popular' | 'discount' | 'veg' | 'new' | 'soldout'; text: string } | undefined;
    unavailable?: string | undefined;
    layout?: 'row' | 'column' | undefined;
    /** Com `to`, o card é um link (e não emite select). */
    to?: RouteLocationRaw | undefined;
  }>(),
  { photoTone: 'pizza', layout: 'row', to: undefined },
);
const emit = defineEmits<{ select: [] }>();

const nameId = useId();
const detailsId = useId();
const initial = computed(() => props.name.trim().charAt(0).toUpperCase());

// Sem `to`, um botão; com `to`, um link; com `to` e indisponível, um div sem foco.
const tag = computed(() =>
  props.to === undefined ? 'button' : props.unavailable ? 'div' : RouterLink,
);
const tagProps = computed(() =>
  props.to === undefined ? { type: 'button' } : props.unavailable ? {} : { to: props.to },
);

function onClick() {
  if (props.to !== undefined || props.unavailable) return;
  emit('select');
}
</script>

<template>
  <component
    :is="tag"
    v-bind="tagProps"
    class="ui-card"
    :class="[`ui-card--${layout}`, { 'ui-card--off': unavailable }]"
    :aria-disabled="unavailable ? 'true' : undefined"
    :aria-labelledby="nameId"
    :aria-describedby="detailsId"
    @click="onClick"
  >
    <span class="ui-card__media" :style="{ background: `var(--ff-photo-${photoTone})` }">
      <img v-if="photoUrl" class="ui-card__photo" :src="photoUrl" alt="" loading="lazy" />
      <slot v-else name="media">
        <span class="ui-card__initial" aria-hidden="true">{{ initial }}</span>
      </slot>
      <UiBadge v-if="badge" :kind="badge.kind" class="ui-card__badge">{{ badge.text }}</UiBadge>
    </span>
    <span class="ui-card__body">
      <span :id="nameId" class="ui-card__name">{{ name }}</span>
      <!-- O nome acessível é só o nome; descrição, preço e motivo viram a descrição. -->
      <span :id="detailsId" class="ui-card__details">
        <span v-if="description" class="ui-card__description">{{ description }}</span>
        <span class="ui-card__foot">
          <UiPrice v-if="priceCents !== undefined" :cents="priceCents" :from="from" />
          <UiBadge v-if="unavailable" kind="soldout">{{ unavailable }}</UiBadge>
          <span v-else class="ui-card__add" aria-hidden="true">
            <QIcon :name="symRoundedAdd" size="20px" />
          </span>
        </span>
      </span>
    </span>
  </component>
</template>

<style scoped>
.ui-card {
  display: flex;
  gap: var(--ff-space-3);
  width: 100%;
  min-height: 44px;
  padding: var(--ff-space-3);
  box-sizing: border-box;
  border: 0;
  border-radius: var(--ff-radius-lg);
  background: var(--ff-surface);
  box-shadow: var(--ff-shadow-sm);
  color: var(--ff-ink);
  font: inherit;
  text-align: left;
  text-decoration: none;
  cursor: pointer;
  transition:
    box-shadow var(--ff-duration-state),
    transform var(--ff-duration-state);
}
.ui-card--column {
  flex-direction: column;
}
.ui-card--off {
  cursor: not-allowed;
}
.ui-card__media {
  position: relative;
  display: grid;
  flex: none;
  place-items: center;
  overflow: hidden;
  border-radius: var(--ff-radius-md);
}
.ui-card--row .ui-card__media {
  width: 96px;
  height: 96px;
}
.ui-card--column .ui-card__media {
  width: 100%;
  aspect-ratio: 4 / 3;
}
.ui-card__photo {
  width: 100%;
  height: 100%;
  object-fit: cover;
  transition: transform var(--ff-duration-layer);
}
.ui-card--off .ui-card__photo,
.ui-card--off .ui-card__initial {
  filter: grayscale(1);
}
.ui-card__initial {
  font-family: var(--ff-font-display);
  font-size: 24px;
  font-weight: 700;
  color: var(--ff-ink-2);
}
.ui-card__badge {
  position: absolute;
  top: var(--ff-space-2);
  left: var(--ff-space-2);
  white-space: nowrap;
}
.ui-card__body {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: var(--ff-space-1);
  min-width: 0;
}
.ui-card__details {
  display: contents;
}
.ui-card__name {
  font-size: 16px;
  font-weight: 700;
  line-height: 22px;
}
.ui-card__description {
  display: -webkit-box;
  overflow: hidden;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  font-size: 14px;
  line-height: 20px;
  color: var(--ff-ink-2);
}
.ui-card__foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--ff-space-2);
  margin-top: auto;
}
.ui-card__add {
  display: grid;
  flex: none;
  place-items: center;
  /* Desenho de 36 px dentro de um alvo de 44 px (o card inteiro é o botão). */
  width: 36px;
  height: 36px;
  margin: 4px;
  border-radius: var(--ff-radius-pill);
  background: var(--ff-primary);
  color: var(--ff-on-primary);
}
@media (hover: hover) {
  .ui-card:not(.ui-card--off):hover {
    box-shadow: var(--ff-shadow-md);
  }
  .ui-card:not(.ui-card--off):hover .ui-card__photo {
    transform: scale(1.03);
  }
}
.ui-card:active:not(.ui-card--off) {
  transform: scale(0.98);
}
@media (prefers-reduced-motion: reduce) {
  .ui-card:active:not(.ui-card--off),
  .ui-card:not(.ui-card--off):hover .ui-card__photo {
    transform: none;
  }
}
</style>
