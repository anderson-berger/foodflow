// Provedores externos de CEP e geocodificação (spec 023; decisões 198 e 201).
// Todos recebem o fetch por parâmetro: os testes passam um falso, nunca há rede de verdade.
import { BRAND, type CepLookupResult, type GeoPoint, type IbgeCity } from '@foodflow/contracts';
import { z } from 'zod';

export type Fetch = typeof fetch;

const TIMEOUT_MS = 3000;
// O Nominatim e o BrasilAPI pedem um User-Agent que identifique quem chama.
const USER_AGENT = `${BRAND.name}/1.0 (endereco-da-loja)`;

/** `failed` = o serviço caiu, demorou ou respondeu lixo. `not_found` = ele respondeu que não existe. */
export type ProviderResult<T> =
  { status: 'found'; value: T } | { status: 'not_found' } | { status: 'failed' };

async function getJson(
  fetchFn: Fetch,
  url: string,
): Promise<{ status: number; body: unknown } | null> {
  try {
    const response = await fetchFn(url, {
      headers: { 'user-agent': USER_AGENT, accept: 'application/json' },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const body: unknown = await response.json().catch(() => null);
    return { status: response.status, body };
  } catch {
    return null;
  }
}

// Coordenada às vezes vem como texto, às vezes como número, às vezes vazia.
// Vazio vira undefined, não 0: o coerce faria "" virar o ponto (0, 0), no meio do oceano.
const coordinate = z.preprocess(
  (value) => (value === '' || value === null ? undefined : value),
  z.coerce.number().finite().optional(),
);

const BrasilApiCep = z.object({
  cep: z.string(),
  state: z.string(),
  city: z.string(),
  neighborhood: z.string().nullish(),
  street: z.string().nullish(),
  location: z
    .object({
      coordinates: z
        .object({ latitude: coordinate.optional(), longitude: coordinate.optional() })
        .partial()
        .optional(),
    })
    .partial()
    .nullish(),
});

const blank = (value: string | null | undefined): string | null => {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
};

function validPoint(lat: number | undefined, lng: number | undefined): GeoPoint | null {
  if (lat === undefined || lng === undefined) return null;
  if (lat === 0 && lng === 0) return null; // "sem coordenada" disfarçado
  const point = { lat, lng };
  return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? point : null;
}

export async function brasilApiCep(
  fetchFn: Fetch,
  cep: string,
): Promise<ProviderResult<CepLookupResult>> {
  const res = await getJson(fetchFn, `https://brasilapi.com.br/api/cep/v2/${cep}`);
  if (res === null) return { status: 'failed' };
  if (res.status === 404) return { status: 'not_found' };
  if (res.status !== 200) return { status: 'failed' };
  const parsed = BrasilApiCep.safeParse(res.body);
  if (!parsed.success) return { status: 'failed' };
  const data = parsed.data;
  const coordinates = data.location?.coordinates;
  return {
    status: 'found',
    value: {
      postalCode: cep,
      street: blank(data.street),
      district: blank(data.neighborhood),
      city: data.city,
      state: data.state.toUpperCase(),
      cityIbgeCode: null, // a v2 não traz o código IBGE
      location: validPoint(coordinates?.latitude, coordinates?.longitude),
    },
  };
}

const ViaCep = z.union([
  z.object({ erro: z.unknown() }),
  z.object({
    logradouro: z.string().nullish(),
    bairro: z.string().nullish(),
    localidade: z.string(),
    uf: z.string(),
    ibge: z.string().nullish(),
  }),
]);

export async function viaCep(
  fetchFn: Fetch,
  cep: string,
): Promise<ProviderResult<CepLookupResult>> {
  const res = await getJson(fetchFn, `https://viacep.com.br/ws/${cep}/json/`);
  if (res === null || res.status !== 200) {
    return res !== null && res.status === 400 ? { status: 'not_found' } : { status: 'failed' };
  }
  const parsed = ViaCep.safeParse(res.body);
  if (!parsed.success) return { status: 'failed' };
  const data = parsed.data;
  if ('erro' in data) return { status: 'not_found' };
  const ibge = blank(data.ibge);
  return {
    status: 'found',
    value: {
      postalCode: cep,
      street: blank(data.logradouro),
      district: blank(data.bairro),
      city: data.localidade,
      state: data.uf.toUpperCase(),
      cityIbgeCode: ibge !== null && /^\d{7}$/.test(ibge) ? ibge : null,
      location: null, // o ViaCEP não traz coordenada
    },
  };
}

const NominatimList = z.array(z.object({ lat: coordinate, lon: coordinate }));

export interface GeocodeQuery {
  street: string;
  number: string;
  city: string;
  state: string;
}

/** O Nominatim (OSM): decisão 201. O limite de 1 consulta por segundo é do serviço, não daqui. */
export async function nominatimLocate(
  fetchFn: Fetch,
  query: GeocodeQuery,
): Promise<ProviderResult<GeoPoint>> {
  const params = new URLSearchParams({
    format: 'jsonv2',
    limit: '1',
    countrycodes: 'br',
    // Busca livre: a estruturada espera o nome do estado, e aqui só há a sigla (SP).
    q: `${query.street}, ${query.number}, ${query.city} - ${query.state}`,
  });
  const res = await getJson(
    fetchFn,
    `https://nominatim.openstreetmap.org/search?${params.toString()}`,
  );
  if (res === null || res.status !== 200) return { status: 'failed' };
  const parsed = NominatimList.safeParse(res.body);
  if (!parsed.success) return { status: 'failed' };
  const first = parsed.data[0];
  if (!first) return { status: 'not_found' };
  const point = validPoint(first.lat, first.lon);
  return point ? { status: 'found', value: point } : { status: 'not_found' };
}

const IbgeMunicipalities = z.array(z.object({ id: z.number().int(), nome: z.string().min(1) }));

/** Municípios de uma UF na API de localidades do IBGE (spec 032). Ordem alfabética. */
export async function ibgeCities(
  fetchFn: Fetch,
  state: string,
): Promise<ProviderResult<IbgeCity[]>> {
  const res = await getJson(
    fetchFn,
    `https://servicodados.ibge.gov.br/api/v1/localidades/estados/${state}/municipios`,
  );
  if (res === null || res.status !== 200) return { status: 'failed' };
  const parsed = IbgeMunicipalities.safeParse(res.body);
  if (!parsed.success) return { status: 'failed' };
  const items = parsed.data
    .map((city) => ({ code: String(city.id), name: city.nome, state }))
    .filter((city) => /^\d{7}$/.test(city.code))
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  return items.length > 0 ? { status: 'found', value: items } : { status: 'not_found' };
}
