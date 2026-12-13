// /api/public/cep e /api/staff/geo (spec 023).
import { CepLookupResult, GeocodeResult, type GeocodeInput } from '@foodflow/contracts';
import type { Request } from './http.js';

export function geoApi(request: Request) {
  return {
    /** Pública. O CEP vai com 8 dígitos, sem hífen. */
    lookupCep: (cep: string) =>
      request(`/public/cep/${encodeURIComponent(cep.replace(/\D/g, ''))}`, CepLookupResult),

    /** Só o admin: acha o ponto do endereço quando o CEP não trouxe coordenada. */
    locate: (query: GeocodeInput) =>
      request(`/staff/geo/locate?${new URLSearchParams({ ...query })}`, GeocodeResult),
  };
}
