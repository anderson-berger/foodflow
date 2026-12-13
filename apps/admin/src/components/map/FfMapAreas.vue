<script setup lang="ts">
// Mapa das áreas de entrega (spec 028; decisão 197): contorno de cada bairro, pino da loja e,
// só no modo desenhar ou editar, o Geoman. Quem grava é a tela; aqui só sai `change`.
import type { GeoPoint, GeoPolygon, OfficialNeighborhood } from '@foodflow/contracts';
import './leaflet-global';
import '@geoman-io/leaflet-geoman-free';
import '@geoman-io/leaflet-geoman-free/dist/leaflet-geoman.css';
import L from 'leaflet';
import { ref, watch } from 'vue';
import { ringCorners, toGeoPolygon } from '../../modules/units/area-form';
import { BRAZIL, pinIcon, toLatLng, useLeafletMap } from './useLeafletMap';

export interface MapArea {
  id: string;
  name: string;
  active: boolean;
  area: GeoPolygon | null;
}

const props = withDefaults(
  defineProps<{
    areas: readonly MapArea[];
    selectedId: string | null;
    editing: 'draw' | 'edit' | null;
    /** Onde o mapa abre sem pino da loja. */
    center?: GeoPoint | null;
    storePoint?: GeoPoint | null;
    officialAreas?: readonly OfficialNeighborhood[];
    /** O bairro oficial escolhido, destacado. */
    pickedCode?: string | null;
  }>(),
  { center: null, storePoint: null, officialAreas: () => [], pickedCode: null },
);
const emit = defineEmits<{
  select: [id: string];
  pickOfficial: [code: string];
  change: [id: string, area: GeoPolygon | null];
}>();

const el = ref<HTMLDivElement | null>(null);
let layer: L.LayerGroup | null = null;
let storeMarker: L.Marker | null = null;
let editLayer: L.Polygon | null = null;

function startView(): { at: GeoPoint; zoom: number } {
  if (props.storePoint) return { at: props.storePoint, zoom: 14 };
  if (props.center) return { at: props.center, zoom: 13 };
  return { at: BRAZIL, zoom: 4 };
}

const leaflet = useLeafletMap(el, startView, (map) => {
  layer = L.layerGroup().addTo(map);
  map.on('pm:create', (event) => {
    const shape = event.layer as L.Polygon;
    const id = props.selectedId;
    map.removeLayer(shape);
    if (id) emit('change', id, toGeoPolygon(corners(shape)));
  });
  paint();
  setStore();
});

const corners = (shape: L.Polygon) => (shape.getLatLngs()[0] as L.LatLng[]) ?? [];

function paint() {
  const map = leaflet.get();
  if (!map || !layer) return;
  map.pm.disableDraw();
  editLayer?.pm.disable();
  editLayer = null;
  layer.clearLayers();
  // Os oficiais entram primeiro: ficam atrás. Durante o desenho ou a edição não recebem clique.
  const pickable = props.editing === null;
  for (const official of props.officialAreas) {
    const picked = official.code === props.pickedCode;
    const shape = L.polygon(ringCorners(official.area), {
      color: '#2f5f9e',
      weight: picked ? 3 : 1.5,
      dashArray: '6 6',
      fillColor: '#2f5f9e',
      fillOpacity: picked ? 0.3 : 0.06,
      interactive: pickable,
    }).addTo(layer);
    if (pickable) {
      shape.bindTooltip(official.name, { sticky: true });
      shape.on('click', () => emit('pickOfficial', official.code));
    }
  }
  for (const row of props.areas) {
    if (!row.area) continue;
    const selected = row.id === props.selectedId;
    const color = row.active ? '#1e6b47' : '#7a7f87';
    const shape = L.polygon(ringCorners(row.area), {
      color,
      weight: selected ? 4 : 2,
      fillColor: color,
      fillOpacity: selected ? 0.35 : 0.18,
    }).addTo(layer);
    shape.bindTooltip(row.name, { sticky: true });
    shape.on('click', () => emit('select', row.id));
    if (selected) {
      shape.bringToFront();
      if (props.editing === 'edit') {
        editLayer = shape;
        shape.pm.enable({ allowSelfIntersection: false });
        shape.on('pm:edit', () => emit('change', row.id, toGeoPolygon(corners(shape))));
        shape.on('pm:vertexremoved', () => emit('change', row.id, toGeoPolygon(corners(shape))));
      }
    }
  }
  if (props.editing === 'draw' && props.selectedId) {
    // Fecha tocando no primeiro canto: o duplo toque falha no celular e dá zoom no mapa.
    map.pm.enableDraw('Polygon', { allowSelfIntersection: false });
  }
}

function setStore() {
  const map = leaflet.get();
  if (!map) return;
  storeMarker?.remove();
  storeMarker = null;
  if (props.storePoint) {
    storeMarker = L.marker(toLatLng(props.storePoint), {
      icon: pinIcon,
      interactive: false,
      keyboard: false,
    }).addTo(map);
  }
}

watch(
  () => [props.areas, props.selectedId, props.editing, props.officialAreas, props.pickedCode],
  paint,
  { deep: true },
);
watch(
  () => props.storePoint,
  () => {
    setStore();
    const map = leaflet.get();
    if (map && props.storePoint) map.setView(toLatLng(props.storePoint), 14);
  },
);
watch(
  () => props.center,
  (next) => {
    const map = leaflet.get();
    if (map && next && !props.storePoint) map.setView(toLatLng(next), 13);
  },
);
</script>

<template>
  <div
    ref="el"
    class="ff-areas"
    role="application"
    aria-label="Mapa das áreas de entrega por bairro"
  />
</template>

<style scoped>
.ff-areas {
  width: 100%;
  height: 360px;
  border: 1px solid var(--ff-border);
  border-radius: var(--ff-radius-option);
  /* O Leaflet põe controles em z-index alto: o cartão fica abaixo do cabeçalho e da barra. */
  isolation: isolate;
}

:global(.ff-map-pin) {
  background: none;
  border: 0;
}
</style>
