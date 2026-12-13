// Conversor do GeoJSON do WFS do IBGE (spec 031): puro, sem rede.
import { GeoPolygon } from '@foodflow/contracts';
import { describe, expect, it } from 'vitest';
import { convertIbgeNeighborhoods } from '../ibge-neighborhoods.js';

const props = (code: string, name: string) => ({
  cd_bairro: code,
  nm_bairro: name,
  cd_mun: '4106902',
  nm_mun: 'Curitiba',
  sigla_uf: 'PR',
});

const square = (x: number, y: number, size: number): number[][] => [
  [x, y],
  [x + size, y],
  [x + size, y + size],
  [x, y + size],
  [x, y],
];

/** Círculo com n pontos (fechado), para passar de 500. */
function circle(n: number): number[][] {
  const points = Array.from({ length: n }, (_, i) => [
    -49.3 + 0.01 * Math.cos((2 * Math.PI * i) / n),
    -25.4 + 0.01 * Math.sin((2 * Math.PI * i) / n),
  ]);
  return [...points, points[0]!];
}

describe('convertIbgeNeighborhoods', () => {
  it('Polygon de 1.080 pontos vira anel válido com até 500 pontos', () => {
    const { rows, skipped } = convertIbgeNeighborhoods({
      features: [
        {
          properties: props('4106902001', 'Centro'),
          geometry: { type: 'Polygon', coordinates: [circle(1080)] },
        },
      ],
    });
    expect(skipped).toBe(0);
    expect(rows).toHaveLength(1);
    const ring = rows[0]!.area.coordinates[0];
    expect(ring.length).toBeLessThanOrEqual(500);
    expect(ring.length).toBeGreaterThan(3);
    expect(GeoPolygon.safeParse(rows[0]!.area).success).toBe(true);
    expect(rows[0]).toMatchObject({ code: '4106902001', cityIbgeCode: '4106902', state: 'PR' });
  });

  it('MultiPolygon fica com a maior parte', () => {
    const { rows } = convertIbgeNeighborhoods({
      features: [
        {
          properties: props('4106902002', 'Ilha'),
          geometry: {
            type: 'MultiPolygon',
            coordinates: [[square(-49, -25, 0.001)], [square(-48, -24, 0.01)]],
          },
        },
      ],
    });
    expect(rows[0]!.area.coordinates[0][0]).toEqual([-48, -24]);
  });

  it('descarta os buracos e fecha o anel aberto', () => {
    const open = square(-49, -25, 0.01).slice(0, 4);
    const { rows } = convertIbgeNeighborhoods({
      features: [
        {
          properties: props('4106902003', 'Com buraco'),
          geometry: { type: 'Polygon', coordinates: [open, square(-48.999, -24.999, 0.001)] },
        },
      ],
    });
    const { coordinates } = rows[0]!.area;
    expect(coordinates).toHaveLength(1);
    expect(coordinates[0][0]).toEqual(coordinates[0][coordinates[0].length - 1]);
  });

  it('pula o bairro sem geometria ou com código inválido e conta', () => {
    const { rows, skipped } = convertIbgeNeighborhoods({
      features: [
        { properties: props('4106902004', 'Sem forma'), geometry: null },
        {
          properties: props('12', 'Código ruim'),
          geometry: { type: 'Polygon', coordinates: [square(0, 0, 1)] },
        },
        {
          properties: props('4106902005', 'Bom'),
          geometry: { type: 'Polygon', coordinates: [square(0, 0, 1)] },
        },
      ],
    });
    expect(rows.map((r) => r.name)).toEqual(['Bom']);
    expect(skipped).toBe(2);
  });

  it('recusa o que não é GeoJSON de bairros', () => {
    expect(() => convertIbgeNeighborhoods({ foo: 1 })).toThrow(/GeoJSON/);
  });
});
