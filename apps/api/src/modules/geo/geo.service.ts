// CEP e localização do endereço (spec 023). Cache de 30 dias; só resposta achada é guardada.
import {
  CepLookupResult,
  GeoPoint,
  IbgeCityList,
  type IbgeCity,
  type GeocodeInput,
  type GeocodeResult,
} from '@foodflow/contracts';
import { throttle } from '../../platform/auth/throttle.js';
import type { Clock } from '../../platform/clock.js';
import { AppError } from '../../platform/http/errors.js';
import { geoRepo } from '../../platform/db/global-repos/geo-lookups.repo.js';
import { brasilApiCep, ibgeCities, nominatimLocate, viaCep, type Fetch } from './geo.providers.js';

/** As janelas são de até 1 h, a maior de LIMITS: o cleanupExpired não muda. */
export const GEO_LIMITS = {
  cepIp: { limit: 60, windowSeconds: 60 * 60 },
  // Política do OSM: no máximo 1 consulta por segundo, somando o sistema todo.
  nominatim: { limit: 1, windowSeconds: 1 },
} as const;

interface Deps {
  fetch: Fetch;
  clock: Clock;
}

/** Rota pública: o limite é por IP, e vale também para quem acerta o cache. */
export async function lookupCep(
  deps: Deps & { ip: string },
  cep: string,
): Promise<CepLookupResult> {
  const now = deps.clock.now();
  await throttle.reserveCharges([{ key: `cep_ip:${deps.ip}`, ...GEO_LIMITS.cepIp }], now);

  const cached = CepLookupResult.safeParse(await geoRepo.find('cep', cep, now));
  if (cached.success) return cached.data;

  const first = await brasilApiCep(deps.fetch, cep);
  if (first.status === 'found') return remember(cep, first.value, now);

  const second = await viaCep(deps.fetch, cep);
  if (second.status === 'found') return remember(cep, second.value, now);
  // O ViaCEP responde "não existe" mesmo quando o BrasilAPI caiu; o BrasilAPI sozinho também.
  if (second.status === 'not_found' || first.status === 'not_found') {
    throw new AppError('cep_not_found');
  }
  throw new AppError('cep_unavailable');
}

async function remember(cep: string, value: CepLookupResult, now: Date): Promise<CepLookupResult> {
  await geoRepo.save('cep', cep, value, now);
  return value;
}

const geocodeKey = (q: GeocodeInput) =>
  [q.state, q.city, q.street, q.number].map((part) => part.toLowerCase()).join('|');

/** Rota de staff. Sem resultado, devolve location nulo (o mapa abre no Brasil). */
export async function locateAddress(deps: Deps, query: GeocodeInput): Promise<GeocodeResult> {
  const now = deps.clock.now();
  const key = geocodeKey(query);

  const cached = GeoPoint.safeParse(await geoRepo.find('geocode', key, now));
  if (cached.success) return { location: cached.data };

  // Só quem vai ao Nominatim gasta a cota de 1 por segundo.
  await throttle.reserveCharges([{ key: 'nominatim:global', ...GEO_LIMITS.nominatim }], now);
  const result = await nominatimLocate(deps.fetch, query);
  if (result.status === 'failed') throw new AppError('geocode_unavailable');
  if (result.status === 'not_found') return { location: null };
  await geoRepo.save('geocode', key, result.value, now);
  return { location: result.value };
}

/** Os dois primeiros dígitos do código do município são o código IBGE da UF. */
const STATE_BY_IBGE_PREFIX: Record<string, string> = {
  '11': 'RO',
  '12': 'AC',
  '13': 'AM',
  '14': 'RR',
  '15': 'PA',
  '16': 'AP',
  '17': 'TO',
  '21': 'MA',
  '22': 'PI',
  '23': 'CE',
  '24': 'RN',
  '25': 'PB',
  '26': 'PE',
  '27': 'AL',
  '28': 'SE',
  '29': 'BA',
  '31': 'MG',
  '32': 'ES',
  '33': 'RJ',
  '35': 'SP',
  '41': 'PR',
  '42': 'SC',
  '43': 'RS',
  '50': 'MS',
  '51': 'MT',
  '52': 'GO',
  '53': 'DF',
};

/** Municípios da UF, do cache (30 dias) ou do IBGE. Rota de staff (spec 032). */
export async function listCities(deps: Deps, state: string): Promise<IbgeCityList> {
  const now = deps.clock.now();
  const cached = IbgeCityList.safeParse(await geoRepo.find('cities', state, now));
  if (cached.success) return cached.data;

  const result = await ibgeCities(deps.fetch, state);
  if (result.status === 'failed') throw new AppError('geocode_unavailable');
  const list = { items: result.status === 'found' ? result.value : [] };
  if (result.status === 'found') await geoRepo.save('cities', state, list, now);
  return list;
}

/** O município pelo código de 7 dígitos, na lista da UF dele; 400 se o código não existe. */
export async function findCity(deps: Deps, code: string): Promise<IbgeCity> {
  const state = STATE_BY_IBGE_PREFIX[code.slice(0, 2)];
  const city = state
    ? (await listCities(deps, state)).items.find((c) => c.code === code)
    : undefined;
  if (!city) throw new AppError('validation_failed', [{ path: 'cityIbgeCode', issue: 'unknown' }]);
  return city;
}
