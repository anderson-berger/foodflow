// /api/staff/units/:unitId: funcionamento da unidade (spec 005, seção 9.1).
import {
  IbgeCityList,
  Neighborhood,
  OfficialNeighborhoodList,
  PixPreviewResult,
  UnitOperation,
  UnitSettings,
  type CreateNeighborhoodInput,
  type PutUnitSettingsInput,
  type PutUnitShiftsInput,
  type UpdateNeighborhoodInput,
} from '@foodflow/contracts';
import type { Request } from './http.js';

const Shifts = UnitOperation.shape.shifts;
const Neighborhoods = UnitOperation.shape.neighborhoods;

const base = (unitId: string) => `/staff/units/${encodeURIComponent(unitId)}`;

// A resposta de cada rota está em apps/api/src/modules/units/units.operation.service.ts.
export function unitsOperationApi(request: Request) {
  return {
    getUnitOperation: (unitId: string) => request(`${base(unitId)}/operation`, UnitOperation),

    putUnitShifts: (unitId: string, input: PutUnitShiftsInput) =>
      request(`${base(unitId)}/shifts`, Shifts, { method: 'PUT', body: input }),

    putUnitSettings: (unitId: string, input: PutUnitSettingsInput) =>
      request(`${base(unitId)}/settings`, UnitSettings, { method: 'PUT', body: input }),

    /** `city` é o código IBGE; sem ele, vale a cidade da loja. */
    listOfficialNeighborhoods: (unitId: string, city?: string) =>
      request(
        `${base(unitId)}/neighborhoods/official${city ? `?${new URLSearchParams({ city })}` : ''}`,
        OfficialNeighborhoodList,
      ),

    /** Municípios de uma UF (IBGE), para o diálogo "Adicionar cidade". */
    cities: (state: string) =>
      request(`/staff/geo/cities?${new URLSearchParams({ state })}`, IbgeCityList),

    createNeighborhood: (unitId: string, input: CreateNeighborhoodInput) =>
      request(`${base(unitId)}/neighborhoods`, Neighborhood, { method: 'POST', body: input }),

    updateNeighborhood: (unitId: string, neighborhoodId: string, input: UpdateNeighborhoodInput) =>
      request(`${base(unitId)}/neighborhoods/${encodeURIComponent(neighborhoodId)}`, Neighborhood, {
        method: 'PATCH',
        body: input,
      }),

    reorderNeighborhoods: (unitId: string, ids: string[]) =>
      request(`${base(unitId)}/neighborhoods/order`, Neighborhoods, {
        method: 'PUT',
        body: { ids },
      }),

    pixPreview: (unitId: string, amountCents: number) =>
      request(`${base(unitId)}/pix-preview`, PixPreviewResult, {
        method: 'POST',
        body: { amountCents },
      }),
  };
}
