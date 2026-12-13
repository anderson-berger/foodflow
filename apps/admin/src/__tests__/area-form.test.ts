import { describe, expect, it } from 'vitest';
import {
  areaError,
  MAX_AREA_POINTS,
  ringCorners,
  sameArea,
  toGeoPolygon,
} from '../modules/units/area-form';

const square = [
  { lat: -23.1, lng: -46.1 },
  { lat: -23.1, lng: -46.2 },
  { lat: -23.2, lng: -46.2 },
];

describe('toGeoPolygon', () => {
  it('fecha o anel em [lng, lat]', () => {
    const area = toGeoPolygon(square)!;
    expect(area.coordinates[0]).toHaveLength(4);
    expect(area.coordinates[0][0]).toEqual([-46.1, -23.1]);
    expect(area.coordinates[0][3]).toEqual(area.coordinates[0][0]);
  });

  it('arredonda para 6 casas', () => {
    const area = toGeoPolygon([{ lat: -23.12345678, lng: -46.98765432 }, ...square.slice(1)])!;
    expect(area.coordinates[0][0]).toEqual([-46.987654, -23.123457]);
  });

  it('não duplica o fecho e barra menos de 3 cantos', () => {
    expect(toGeoPolygon([...square, square[0]!])!.coordinates[0]).toHaveLength(4);
    expect(toGeoPolygon(square.slice(0, 2))).toBeNull();
  });
});

describe('ringCorners', () => {
  it('devolve [lat, lng] sem o ponto repetido', () => {
    expect(ringCorners(toGeoPolygon(square)!)).toEqual([
      [-23.1, -46.1],
      [-23.1, -46.2],
      [-23.2, -46.2],
    ]);
  });
});

describe('areaError', () => {
  it('aceita sem contorno e contorno válido', () => {
    expect(areaError(null)).toBeNull();
    expect(areaError(toGeoPolygon(square))).toBeNull();
  });

  it('avisa quando passa de 500 pontos', () => {
    const ring: [number, number][] = Array.from({ length: MAX_AREA_POINTS + 1 }, (_, i) => [
      i / 1e4,
      0,
    ]);
    expect(areaError({ type: 'Polygon', coordinates: [ring] })).toMatch(/500/);
  });

  it('avisa com menos de 3 cantos', () => {
    expect(
      areaError({
        type: 'Polygon',
        coordinates: [
          [
            [0, 0],
            [1, 1],
            [0, 0],
          ],
        ],
      }),
    ).toMatch(/3 cantos/);
  });
});

describe('sameArea', () => {
  it('compara pelos pontos', () => {
    expect(sameArea(null, null)).toBe(true);
    expect(sameArea(toGeoPolygon(square), null)).toBe(false);
    expect(sameArea(toGeoPolygon(square), toGeoPolygon(square))).toBe(true);
    expect(sameArea(toGeoPolygon(square), toGeoPolygon(square.slice().reverse()))).toBe(false);
  });
});
