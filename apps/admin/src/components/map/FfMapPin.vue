<script setup lang="ts">
// Mapa com um pino arrastável (spec 023; decisão 197). Reaproveitável: v-model é o ponto.
// Arrastar o pino ou tocar no mapa move o ponto. Os tiles e a atribuição vêm da configuração.
import type { GeoPoint } from '@foodflow/contracts';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';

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

const BRAZIL: GeoPoint = { lat: -14.235, lng: -51.925 };
const TILE_URL =
  (import.meta.env.MAP_TILE_URL as string | undefined) ??
  'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const ATTRIBUTION = (import.meta.env.MAP_ATTRIBUTION as string | undefined) ?? '© OpenStreetMap';

// Sem as imagens padrão do Leaflet, que o bundler não resolve: o pino é um SVG.
const PIN_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="42" viewBox="0 0 32 42">' +
  '<path d="M16 1C8 1 1.5 7.3 1.5 15c0 10.2 12.2 24.3 13.8 26a1 1 0 0 0 1.4 0C18.3 39.3 30.5 25.2 30.5 15 30.5 7.3 24 1 16 1z" fill="#1e6b47" stroke="#fff" stroke-width="2"/>' +
  '<circle cx="16" cy="15" r="5.5" fill="#fff"/></svg>';
const pinIcon = L.divIcon({
  html: PIN_SVG,
  className: 'ff-map-pin',
  iconSize: [32, 42],
  iconAnchor: [16, 41],
});

const el = ref<HTMLDivElement | null>(null);
let map: L.Map | null = null;
let marker: L.Marker | null = null;

const toLatLng = (p: GeoPoint): L.LatLngExpression => [p.lat, p.lng];

function startView(): { at: GeoPoint; zoom: number } {
  if (point.value) return { at: point.value, zoom: 17 };
  if (props.center) return { at: props.center, zoom: 16 };
  return { at: BRAZIL, zoom: 4 };
}

function place(next: GeoPoint | null) {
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

onMounted(() => {
  if (!el.value) return;
  const { at, zoom } = startView();
  map = L.map(el.value, { center: toLatLng(at), zoom, attributionControl: true });
  L.tileLayer(TILE_URL, { attribution: ATTRIBUTION, maxZoom: 19 }).addTo(map);
  place(point.value);
  map.on('click', (event: L.LeafletMouseEvent) => {
    if (props.disable) return;
    point.value = { lat: event.latlng.lat, lng: event.latlng.lng };
  });
});

// O ponto mudou por fora (CEP, localização) ou por dentro (arrastar): o pino segue, e o mapa
// só se move quando o ponto saiu da área visível ou veio de fora.
watch(point, (next) => {
  place(next);
  if (map && next) map.setView(toLatLng(next), Math.max(map.getZoom(), 16));
});

watch(
  () => props.center,
  (next) => {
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

// O Leaflet guarda eventos no documento: sem destruir, o mapa vaza ao sair da tela.
onBeforeUnmount(() => {
  map?.remove();
  map = null;
  marker = null;
});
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
