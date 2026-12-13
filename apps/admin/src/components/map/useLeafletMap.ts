// Base dos mapas do admin (decisões 197 e 023): tiles e atribuição vindos da configuração,
// ponto de partida e destruição ao sair da tela. Quem usa liga as próprias camadas.
import type { GeoPoint } from '@foodflow/contracts';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { onBeforeUnmount, onMounted, type Ref } from 'vue';

export const BRAZIL: GeoPoint = { lat: -14.235, lng: -51.925 };
const TILE_URL =
  (import.meta.env.MAP_TILE_URL as string | undefined) ??
  'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const ATTRIBUTION = (import.meta.env.MAP_ATTRIBUTION as string | undefined) ?? '© OpenStreetMap';

// Sem as imagens padrão do Leaflet, que o bundler não resolve: o pino é um SVG.
const PIN_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="42" viewBox="0 0 32 42">' +
  '<path d="M16 1C8 1 1.5 7.3 1.5 15c0 10.2 12.2 24.3 13.8 26a1 1 0 0 0 1.4 0C18.3 39.3 30.5 25.2 30.5 15 30.5 7.3 24 1 16 1z" fill="#1e6b47" stroke="#fff" stroke-width="2"/>' +
  '<circle cx="16" cy="15" r="5.5" fill="#fff"/></svg>';
export const pinIcon = L.divIcon({
  html: PIN_SVG,
  className: 'ff-map-pin',
  iconSize: [32, 42],
  iconAnchor: [16, 41],
});

export const toLatLng = (p: GeoPoint): L.LatLngExpression => [p.lat, p.lng];

/** Cria o mapa ao montar e o destrói ao sair: sem isso o Leaflet vaza eventos no documento. */
export function useLeafletMap(
  el: Ref<HTMLDivElement | null>,
  start: () => { at: GeoPoint; zoom: number },
  ready: (map: L.Map) => void,
) {
  let map: L.Map | null = null;

  onMounted(() => {
    if (!el.value) return;
    const { at, zoom } = start();
    map = L.map(el.value, { center: toLatLng(at), zoom, attributionControl: true });
    L.tileLayer(TILE_URL, { attribution: ATTRIBUTION, maxZoom: 19 }).addTo(map);
    ready(map);
  });

  onBeforeUnmount(() => {
    map?.remove();
    map = null;
  });

  return { get: () => map };
}
