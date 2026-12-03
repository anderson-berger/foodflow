// /api/staff/catalog: esgotado e configurações do catálogo (spec 004, seção 9.3).
import {
  AvailabilityResult,
  CatalogSettings,
  type PutCatalogSettingsInput,
  type SetAvailabilityInput,
} from '@foodflow/contracts';
import type { Request } from './http.js';

const base = '/staff/catalog';

export function catalogStaffApi(request: Request) {
  return {
    setAvailability: (input: SetAvailabilityInput) =>
      request(`${base}/availability`, AvailabilityResult, { method: 'PUT', body: input }),
    getCatalogSettings: () => request(`${base}/settings`, CatalogSettings),
    putCatalogSettings: (input: PutCatalogSettingsInput) =>
      request(`${base}/settings`, CatalogSettings, { method: 'PUT', body: input }),
  };
}
