// Carrega os bairros oficiais de uma cidade na tabela global geo_neighborhoods (spec 031).
//   npm run geo:load-city -- --ibge 4106902
//   npm run geo:load-city -- --ibge 4106902 --file bairros.geojson   (sem rede)
// Rodar de novo troca a carga anterior da cidade.
import { readFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { z } from 'zod';
import { loadCityNeighborhoods, type LoadedCity } from '../modules/geo/index.js';
import { runIfMain } from './run.js';

const argsSchema = z.object({
  ibge: z.string().regex(/^\d{7}$/, 'o código IBGE da cidade tem 7 dígitos'),
  file: z.string().min(1).optional(),
});

export type { LoadedCity };

/** `source` troca a rede por um GeoJSON já lido (os testes e o --file). */
export async function loadCity(input: { ibge: string; source?: unknown }): Promise<LoadedCity> {
  const parsed = argsSchema.safeParse({ ibge: input.ibge });
  if (!parsed.success) throw new Error(`Dados inválidos: ${parsed.error.issues[0]?.message}`);
  return loadCityNeighborhoods(parsed.data.ibge, { source: input.source });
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
