<script setup lang="ts">
// Mapa com um pino arrastável (spec 023; decisão 197). Reaproveitável: v-model é o ponto.
// Arrastar o pino ou tocar no mapa move o ponto. Os tiles e a atribuição vêm da configuração.
import type { GeoPoint } from '@foodflow/contracts';
import L from 'leaflet';
import { ref, watch } from 'vue';
import { BRAZIL, pinIcon, toLatLng, useLeafletMap } from './useLeafletMap';

const props = withDefaults(
  defineProps<{
    /** Onde o mapa abre quando ainda não há pino. Sem ele, abre no Brasil. */
    center?: GeoPoint | null;
    /** Texto lido por leitor de tela. */
    label?: string;
    disable?: boolean;
  }>(),
  { center: null, label: 'Arraste o pino até a porta da loja', disable: false },
);
const point = defineModel<GeoPoint | null>({ default: null });

const el = ref<HTMLDivElement | null>(null);
let marker: L.Marker | null = null;

function startView(): { at: GeoPoint; zoom: number } {
  if (point.value) return { at: point.value, zoom: 17 };
  if (props.center) return { at: props.center, zoom: 16 };
  return { at: BRAZIL, zoom: 4 };
}

function place(next: GeoPoint | null) {
  const map = leaflet.get();
  if (!map) return;
  if (next === null) {
    marker?.remove();
    marker = null;
    return;
  }
  if (marker) {
    marker.setLatLng(toLatLng(next));
    return;
  }
  marker = L.marker(toLatLng(next), {
    icon: pinIcon,
    draggable: !props.disable,
    keyboard: false,
  }).addTo(map);
  marker.on('dragend', () => {
    const { lat, lng } = marker!.getLatLng();
    point.value = { lat, lng };
  });
}

const leaflet = useLeafletMap(el, startView, (created) => {
  place(point.value);
  created.on('click', (event: L.LeafletMouseEvent) => {
    if (props.disable) return;
    point.value = { lat: event.latlng.lat, lng: event.latlng.lng };
  });
});

// O ponto mudou por fora (CEP, localização) ou por dentro (arrastar): o pino segue, e o mapa
// só se move quando o ponto saiu da área visível ou veio de fora.
watch(point, (next) => {
  place(next);
  const map = leaflet.get();
  if (map && next) map.setView(toLatLng(next), Math.max(map.getZoom(), 16));
});

watch(
  () => props.center,
  (next) => {
    const map = leaflet.get();
    if (map && next && !point.value) map.setView(toLatLng(next), 16);
  },
);

watch(
  () => props.disable,
  (off) => {
    if (off) marker?.dragging?.disable();
    else marker?.dragging?.enable();
  },
);
</script>

<template>
  <div class="ff-map">
    <div ref="el" class="ff-map__canvas" role="application" :aria-label="label" />
    <p class="ff-map__hint">{{ label }}</p>
  </div>
</template>

<style scoped>
.ff-map {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}

.ff-map__canvas {
  width: 100%;
  height: 280px;
  border: 1px solid var(--ff-border);
  border-radius: var(--ff-radius-option);
  /* O Leaflet põe controles em z-index alto: o cartão fica abaixo do cabeçalho e da barra. */
  isolation: isolate;
}

.ff-map__hint {
  margin: 0;
  font-size: 13px;
  color: var(--ff-text-3);
}

:global(.ff-map-pin) {
  background: none;
  border: 0;
}
</style>
