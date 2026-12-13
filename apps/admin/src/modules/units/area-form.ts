// Regras puras do contorno do bairro (spec 028): sem Leaflet, testáveis em happy-dom.
import type { GeoPolygon } from '@foodflow/contracts';

export const MAX_AREA_POINTS = 500;

export interface LatLngLike {
  lat: number;
  lng: number;
}

const round6 = (n: number) => Math.round(n * 1e6) / 1e6;

/** Os cantos do traço viram um anel [lng, lat] fechado, com 6 casas. Menos de 3 cantos: null. */
export function toGeoPolygon(latlngs: readonly LatLngLike[]): GeoPolygon | null {
  const ring = latlngs.map((p): [number, number] => [round6(p.lng), round6(p.lat)]);
  const first = ring[0];
  const last = ring[ring.length - 1];
  // O Leaflet não repete o primeiro canto; se já veio fechado, não duplica.
  if (first && last && first[0] === last[0] && first[1] === last[1]) ring.pop();
  if (ring.length < 3) return null;
  ring.push([ring[0]![0], ring[0]![1]]);
  return { type: 'Polygon', coordinates: [ring] };
}

/** Os cantos de um contorno, sem o ponto repetido do fecho, como [lat, lng]. */
export function ringCorners(area: GeoPolygon): [number, number][] {
  return area.coordinates[0].slice(0, -1).map(([lng, lat]) => [lat, lng]);
}

/** Mensagem quando o contorno não serve; null quando serve ou não há contorno. */
export function areaError(area: GeoPolygon | null): string | null {
  if (area === null) return null;
  const ring = area.coordinates[0];
  if (ring.length - 1 < 3) return 'O contorno precisa de pelo menos 3 cantos';
  if (ring.length > MAX_AREA_POINTS) return `O contorno aceita no máximo ${MAX_AREA_POINTS} pontos`;
  return null;
}

export function sameArea(a: GeoPolygon | null, b: GeoPolygon | null): boolean {
  if (a === null || b === null) return a === b;
  const x = a.coordinates[0];
  const y = b.coordinates[0];
  return x.length === y.length && x.every((p, i) => p[0] === y[i]![0] && p[1] === y[i]![1]);
}
