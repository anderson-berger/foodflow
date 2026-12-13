// Ponto em polígono (spec 030).
import type { GeoPolygon } from '@foodflow/contracts';
import { describe, expect, it } from 'vitest';
import { pointInPolygon } from '../units.area.js';

const square: GeoPolygon = {
  type: 'Polygon',
  coordinates: [
    [
      [0, 0],
      [10, 0],
      [10, 10],
      [0, 10],
      [0, 0],
    ],
  ],
};
// Um "U": o vão entre os braços está fora.
const u: GeoPolygon = {
  type: 'Polygon',
  coordinates: [
    [
      [0, 0],
      [9, 0],
      [9, 9],
      [6, 9],
      [6, 3],
      [3, 3],
      [3, 9],
      [0, 9],
      [0, 0],
    ],
  ],
};

describe('pointInPolygon', () => {
  it('dentro e fora', () => {
    expect(pointInPolygon({ lat: 5, lng: 5 }, square)).toBe(true);
    expect(pointInPolygon({ lat: 5, lng: 11 }, square)).toBe(false);
    expect(pointInPolygon({ lat: -1, lng: 5 }, square)).toBe(false);
  });

  it('na borda e no vértice conta como dentro', () => {
    expect(pointInPolygon({ lat: 5, lng: 0 }, square)).toBe(true);
    expect(pointInPolygon({ lat: 10, lng: 4 }, square)).toBe(true);
    expect(pointInPolygon({ lat: 0, lng: 0 }, square)).toBe(true);
  });

  it('polígono côncavo: o vão do U está fora', () => {
    expect(pointInPolygon({ lat: 6, lng: 4.5 }, u)).toBe(false);
    expect(pointInPolygon({ lat: 6, lng: 1 }, u)).toBe(true);
    expect(pointInPolygon({ lat: 1, lng: 4.5 }, u)).toBe(true);
  });
});
