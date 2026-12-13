// Carga dos bairros do IBGE de uma cidade em geo_neighborhoods (spec 031; na hora, spec 032).
import { z } from 'zod';
import { geoRepo } from '../../platform/db/global-repos/geo-lookups.repo.js';
import { geoNeighborhoodsRepo } from '../../platform/db/global-repos/geo-neighborhoods.repo.js';
import type { Clock } from '../../platform/clock.js';
import { AppError } from '../../platform/http/errors.js';
import type { Fetch } from './geo.providers.js';
import { convertIbgeNeighborhoods } from './ibge-neighborhoods.js';

const WFS_URL = 'https://geoservicos.ibge.gov.br/geoserver/ows';
const LAYER = 'CGMAT:qg_2022_650_bairro_agreg';

const ibgeSchema = z.string().regex(/^\d{7}$/, 'o código IBGE da cidade tem 7 dígitos');

export interface LoadedCity {
  loaded: number;
  skipped: number;
}

/** WFS 1.0.0: devolve [lng, lat] (a 2.0.0 inverte os eixos). */
async function fetchCity(fetchFn: Fetch, ibge: string): Promise<unknown> {
  const url = new URL(WFS_URL);
  url.search = new URLSearchParams({
    service: 'WFS',
    version: '1.0.0',
    request: 'GetFeature',
    typeName: LAYER,
    outputFormat: 'application/json',
    CQL_FILTER: `cd_mun='${ibge}'`,
  }).toString();
  const response = await fetchFn(url, { signal: AbortSignal.timeout(60_000) });
  if (!response.ok) throw new Error(`O WFS do IBGE respondeu ${response.status}.`);
  return response.json();
}

/** `source` troca a rede por um GeoJSON já lido (os testes e o --file da CLI). */
export async function loadCityNeighborhoods(
  ibge: string,
  deps: { fetch?: Fetch; source?: unknown } = {},
): Promise<LoadedCity> {
  const parsed = ibgeSchema.safeParse(ibge);
  if (!parsed.success) throw new Error(`Dados inválidos: ${parsed.error.issues[0]?.message}`);
  const geojson = deps.source ?? (await fetchCity(deps.fetch ?? fetch, parsed.data));
  const { rows, skipped } = convertIbgeNeighborhoods(geojson);
  const own = rows.filter((row) => row.cityIbgeCode === parsed.data);
  await geoNeighborhoodsRepo.replaceCity(parsed.data, own);
  return { loaded: own.length, skipped: skipped + (rows.length - own.length) };
}

/**
 * Garante que a cidade já foi buscada no IBGE: se não tem a marca (30 dias), carrega na hora e
 * grava a marca, também quando a cidade veio sem bairros. Falha do IBGE vira geocode_unavailable.
 */
export async function ensureCityLoaded(
  deps: { fetch: Fetch; clock: Clock },
  ibge: string,
): Promise<void> {
  const now = deps.clock.now();
  if ((await geoRepo.find('neighborhoods', ibge, now)) !== undefined) return;
  // Cidade carregada pelo comando, antes de existir a marca: não busca de novo.
  if ((await geoNeighborhoodsRepo.listByCityCode(ibge)).length === 0) {
    try {
      await loadCityNeighborhoods(ibge, { fetch: deps.fetch });
    } catch {
      throw new AppError('geocode_unavailable');
    }
  }
  await geoRepo.save('neighborhoods', ibge, { loadedAt: now.toISOString() }, now);
}
