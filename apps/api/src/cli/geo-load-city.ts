// Carrega os bairros oficiais de uma cidade na tabela global geo_neighborhoods (spec 031).
//   npm run geo:load-city -- --ibge 4106902
//   npm run geo:load-city -- --ibge 4106902 --file bairros.geojson   (sem rede)
// Rodar de novo troca a carga anterior da cidade.
import { readFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { z } from 'zod';
import { convertIbgeNeighborhoods } from '../modules/geo/index.js';
import { geoNeighborhoodsRepo } from '../platform/db/global-repos/geo-neighborhoods.repo.js';
import { runIfMain } from './run.js';

const WFS_URL = 'https://geoservicos.ibge.gov.br/geoserver/ows';
const LAYER = 'CGMAT:qg_2022_650_bairro_agreg';

const argsSchema = z.object({
  ibge: z.string().regex(/^\d{7}$/, 'o código IBGE da cidade tem 7 dígitos'),
  file: z.string().min(1).optional(),
});

export interface LoadedCity {
  loaded: number;
  skipped: number;
}

/** WFS 1.0.0: devolve [lng, lat] (a 2.0.0 inverte os eixos). */
async function fetchCity(ibge: string): Promise<unknown> {
  const url = new URL(WFS_URL);
  url.search = new URLSearchParams({
    service: 'WFS',
    version: '1.0.0',
    request: 'GetFeature',
    typeName: LAYER,
    outputFormat: 'application/json',
    CQL_FILTER: `cd_mun='${ibge}'`,
  }).toString();
  const response = await fetch(url, { signal: AbortSignal.timeout(60_000) });
  if (!response.ok) throw new Error(`O WFS do IBGE respondeu ${response.status}.`);
  return response.json();
}

/** `source` troca a rede por um GeoJSON já lido (os testes e o --file). */
export async function loadCity(input: { ibge: string; source?: unknown }): Promise<LoadedCity> {
  const parsed = argsSchema.safeParse({ ibge: input.ibge });
  if (!parsed.success) throw new Error(`Dados inválidos: ${parsed.error.issues[0]?.message}`);
  const geojson = input.source ?? (await fetchCity(parsed.data.ibge));
  const { rows, skipped } = convertIbgeNeighborhoods(geojson);
  const own = rows.filter((row) => row.cityIbgeCode === parsed.data.ibge);
  await geoNeighborhoodsRepo.replaceCity(parsed.data.ibge, own);
  return { loaded: own.length, skipped: skipped + (rows.length - own.length) };
}

await runIfMain(import.meta.url, async () => {
  const { values } = parseArgs({
    args: process.argv.slice(2),
    options: { ibge: { type: 'string' }, file: { type: 'string' } },
  });
  const args = argsSchema.safeParse(values);
  if (!args.success) {
    throw new Error(`Dados inválidos: ${args.error.issues.map((i) => i.message).join('; ')}`);
  }
  const source = args.data.file
    ? (JSON.parse(await readFile(args.data.file, 'utf8')) as unknown)
    : undefined;
  const result = await loadCity({ ibge: args.data.ibge, source });
  process.stdout.write(`${result.loaded} bairros gravados, ${result.skipped} pulados.\n`);
  if (result.loaded === 0) {
    process.stdout.write('A malha do IBGE não tem bairros para esta cidade.\n');
  }
});
