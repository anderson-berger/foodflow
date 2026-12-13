// Converte o GeoJSON do WFS do IBGE (camada de bairros do Censo 2022) nas linhas de geo_neighborhoods.
// Puro: não usa rede nem banco (spec 031, decisão 210). O WFS 1.0.0 devolve [lng, lat].
import { GeoPolygon } from '@foodflow/contracts';
import { z } from 'zod';

const MAX_POINTS = 500;
const DECIMALS = 6;

const position = z.tuple([z.number(), z.number()]).rest(z.number());
const ring = z.array(position);

const feature = z.object({
  properties: z.object({
    cd_bairro: z.string(),
    nm_bairro: z.string(),
    cd_mun: z.string(),
    nm_mun: z.string(),
    sigla_uf: z.string(),
  }),
  geometry: z
    .union([
      z.object({ type: z.literal('Polygon'), coordinates: z.array(ring).min(1) }),
      z.object({
        type: z.literal('MultiPolygon'),
        coordinates: z.array(z.array(ring).min(1)).min(1),
      }),
    ])
    .nullable(),
});

const collection = z.object({ features: z.array(feature) });

export interface OfficialNeighborhoodRow {
  code: string;
  cityIbgeCode: string;
  cityName: string;
  state: string;
  name: string;
  area: GeoPolygon;
}

export interface ConvertedCity {
  rows: OfficialNeighborhoodRow[];
  skipped: number;
}

type Point = [number, number];

const round = (n: number): number => Number(n.toFixed(DECIMALS));

/** Área do anel (fórmula do cadarço), só para escolher a maior parte. */
function ringArea(points: Point[]): number {
  let sum = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i]!;
    const b = points[i + 1]!;
    sum += a[0] * b[1] - b[0] * a[1];
  }
  return Math.abs(sum / 2);
}

function distanceToSegment(p: Point, a: Point, b: Point): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const lengthSquared = dx * dx + dy * dy;
  const t =
    lengthSquared === 0
      ? 0
      : Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / lengthSquared));
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}

/** Douglas-Peucker sem recursão: mantém os pontos que se afastam mais que `tolerance`. */
function simplify(points: Point[], tolerance: number): Point[] {
  const keep = new Array<boolean>(points.length).fill(false);
  keep[0] = true;
  keep[points.length - 1] = true;
  const stack: [number, number][] = [[0, points.length - 1]];
  while (stack.length > 0) {
    const [from, to] = stack.pop()!;
    let farthest = -1;
    let max = tolerance;
    for (let i = from + 1; i < to; i++) {
      const d = distanceToSegment(points[i]!, points[from]!, points[to]!);
      if (d > max) {
        max = d;
        farthest = i;
      }
    }
    if (farthest !== -1) {
      keep[farthest] = true;
      stack.push([from, farthest], [farthest, to]);
    }
  }
  return points.filter((_, i) => keep[i]);
}

/** Arredonda, tira repetidos seguidos, fecha o anel e simplifica até caber em 500 pontos. */
function toRing(raw: number[][]): Point[] {
  const points: Point[] = [];
  for (const [lng, lat] of raw) {
    const p: Point = [round(lng!), round(lat!)];
    const last = points[points.length - 1];
    if (!last || last[0] !== p[0] || last[1] !== p[1]) points.push(p);
  }
  const first = points[0];
  const last = points[points.length - 1];
  if (first && last && (first[0] !== last[0] || first[1] !== last[1])) points.push(first);

  let result = points;
  let tolerance = 1e-6;
  while (result.length > MAX_POINTS) {
    result = simplify(points, tolerance);
    tolerance *= 2;
  }
  return result;
}

/** Lê o GeoJSON do WFS. Bairro sem geometria ou que não fica válido é pulado e contado. */
export function convertIbgeNeighborhoods(geojson: unknown): ConvertedCity {
  const parsed = collection.safeParse(geojson);
  if (!parsed.success) throw new Error('O arquivo não é um GeoJSON de bairros do IBGE.');

  const rows: OfficialNeighborhoodRow[] = [];
  let skipped = 0;
  for (const { properties: p, geometry } of parsed.data.features) {
    // Do MultiPolygon fica a maior parte; de cada Polygon, só o anel externo.
    const outers =
      geometry === null
        ? []
        : geometry.type === 'Polygon'
          ? [geometry.coordinates[0]!]
          : geometry.coordinates.map((part) => part[0]!);
    const best = outers.map((outer) => toRing(outer)).sort((a, b) => ringArea(b) - ringArea(a))[0];
    const area = GeoPolygon.safeParse({ type: 'Polygon', coordinates: [best ?? []] });
    const row = {
      code: p.cd_bairro,
      cityIbgeCode: p.cd_mun,
      cityName: p.nm_mun,
      state: p.sigla_uf,
      name: p.nm_bairro,
    };
    if (
      !area.success ||
      !/^\d{10}$/.test(row.code) ||
      !/^\d{7}$/.test(row.cityIbgeCode) ||
      !/^[A-Z]{2}$/.test(row.state) ||
      row.name.length < 1 ||
      row.name.length > 120
    ) {
      skipped += 1;
      continue;
    }
    rows.push({ ...row, area: area.data });
  }
  return { rows, skipped };
}
